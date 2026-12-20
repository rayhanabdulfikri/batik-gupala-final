"""Pipeline asisten bisnis internal: intent -> routing -> RAG -> LLM -> riwayat."""

from __future__ import annotations

import asyncio
import logging
import re
import time
from datetime import date
from typing import Any

from . import config, history
from .business_data import build_facts_async
from .intent.service import intent_service
from .llm import LLMError, chat_completion
from .prompts.chat import OWNER_REFUSAL_MESSAGE, build_owner_messages
from .rag.retriever import retriever
from .text_to_sql import build_sql_facts_async

logger = logging.getLogger(__name__)

ROUTE_BY_INTENT = {
    "tanya_produk": "rag_produk",
    "tanya_penjualan": "rag_penjualan",
    "tanya_pesanan": "rag_pesanan",
    "tanya_keuangan": "rag_keuangan",
    "di_luar_konteks": "tolak_di_luar_konteks",
}

EXTRACTIVE_NOTICE = (
    "Model generatif belum dikonfigurasi, jadi jawaban ini disusun langsung dari "
    "basis pengetahuan internal Batik Gupala (mode ekstraktif)."
)


def _extractive_answer(sources: list[dict[str, Any]]) -> str:
    lines: list[str] = []
    for item in sources[:2]:
        snippet = " ".join(str(item.get("content", "")).split())
        if len(snippet) > 420:
            snippet = snippet[:417].rstrip() + "..."
        if snippet:
            lines.append(f"- {snippet}")

    if lines:
        return "Berikut informasi dari data internal Batik Gupala:\n" + "\n".join(lines)
    return (
        "Maaf, data tersebut belum tersedia di basis pengetahuan internal Batik Gupala. "
        "Pastikan data dashboard sudah diunggah atau lengkapi data yang diperlukan."
    )


BULAN_HARI_INI = {
    1: "Januari",
    2: "Februari",
    3: "Maret",
    4: "April",
    5: "Mei",
    6: "Juni",
    7: "Juli",
    8: "Agustus",
    9: "September",
    10: "Oktober",
    11: "November",
    12: "Desember",
}


def _today_label() -> str:
    today = date.today()
    return f"{today.day} {BULAN_HARI_INI[today.month]} {today.year}"


FLASHBACK_EXCHANGES = 3
FLASHBACK_ANSWER_CHARS = 600

# Awalan pertanyaan lanjutan yang mengandalkan konteks pesan sebelumnya.
FOLLOW_UP_PREFIXES = (
    "kalau",
    "jika",
    "lalu",
    "terus",
    "dan ",
    "yang",
    "itu",
    "begitu",
    "bagaimana dengan",
    "maksudnya",
    "maksud saya",
    "tahun itu",
    "bulan itu",
    "periode itu",
    "produk itu",
    "tolong ulangi",
)


def _looks_like_follow_up(question: str) -> bool:
    """True bila pertanyaan pendek/berawalan lanjutan, mis. \"kalau Oktober?\"."""
    text = (question or "").strip().lower()
    if not text:
        return False
    if any(text.startswith(prefix) for prefix in FOLLOW_UP_PREFIXES):
        return True
    return len(re.findall(r"\w+", text)) <= 4


# Kata kunci topik bisnis: dipakai bila classifier intent memilih
# "di_luar_konteks" tetapi pertanyaan jelas menyangkut bisnis (mis. "tolong
# berikan revenue tanggal 11 november"), agar tidak langsung ditolak.
_INTENT_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    (
        "tanya_penjualan",
        (
            "penjualan", "omzet", "revenue", "terlaris", "terjual", "unit",
            "aov", "nilai pesanan", "tren penjualan",
        ),
    ),
    (
        "tanya_keuangan",
        (
            "biaya", "komisi", "potongan", "dana", "cair", "settlement",
            "pencairan", "pendapatan", "laba", "hpp", "refund", "keuangan",
            "penarikan",
        ),
    ),
    (
        "tanya_pesanan",
        (
            "pesanan", "order", "pembatalan", "dibatalkan", "retur", "dikirim",
            "status", "ekspedisi", "pengiriman",
        ),
    ),
    (
        "tanya_produk",
        (
            "produk", "motif", "katalog", "sku", "ukuran", "kemeja", "hem",
            "kain", "bahan", "stok", "harga",
        ),
    ),
)


def _fallback_business_intent(question: str) -> str | None:
    """Intent bisnis dari kata kunci bila classifier menganggapnya luar konteks."""
    text = (question or "").lower()
    for intent, keywords in _INTENT_KEYWORDS:
        if any(keyword in text for keyword in keywords):
            return intent
    return None


def _conversation_turns(session_id: str | None) -> list[dict[str, str]]:
    """Beberapa pasangan tanya-jawab terakhir dalam sesi sebagai memori model."""
    if not session_id:
        return []
    try:
        rows = history.session_turns(session_id, limit=FLASHBACK_EXCHANGES)
    except Exception as exc:  # riwayat gagal dibaca tidak boleh menggagalkan chat
        logger.warning("Gagal membaca riwayat sesi %s: %s", session_id, exc)
        return []
    turns: list[dict[str, str]] = []
    for row in rows:
        question = str(row.get("question") or "").strip()
        answer = str(row.get("answer") or "").strip()
        if not question or not answer:
            continue
        if len(answer) > FLASHBACK_ANSWER_CHARS:
            answer = answer[: FLASHBACK_ANSWER_CHARS - 3].rstrip() + "..."
        turns.append({"role": "user", "content": question})
        turns.append({"role": "assistant", "content": answer})
    return turns


def _public_sources(sources: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "id": item.get("id"),
            "title": item.get("title"),
            "source": item.get("source"),
            "score": item.get("score"),
        }
        for item in sources
    ]


async def process_chat(
    text: str,
    top_k: int | None = None,
    model_mode: str | None = None,
    session_id: str | None = None,
) -> dict[str, Any]:
    started = time.perf_counter()
    question = text.strip()
    session_id = (session_id or "").strip() or None

    conversation = _conversation_turns(session_id)
    intent_result = intent_service.predict(question)
    intent = intent_result["intent"]
    confidence = intent_result["confidence"]

    # Pertanyaan lanjutan ("kalau Oktober?") sering dinilai di luar konteks bila
    # berdiri sendiri. Gabungkan dengan pertanyaan pengguna sebelumnya khusus untuk
    # deteksi intent agar konteks sesi tetap terjaga.
    previous_question = next(
        (
            turn["content"]
            for turn in reversed(conversation)
            if turn.get("role") == "user" and turn.get("content")
        ),
        "",
    )
    if intent == "di_luar_konteks" and conversation and _looks_like_follow_up(question):
        if previous_question:
            combined = f"{previous_question} {question}"
            combined_result = intent_service.predict(combined)
            if combined_result["intent"] != "di_luar_konteks":
                intent_result = combined_result
                intent = combined_result["intent"]
                confidence = combined_result["confidence"]

    # Classifier bisa terlalu ketat untuk kalimat seperti "tolong berikan revenue
    # tanggal 11 november". Bila kata kuncinya jelas bisnis, jangan tolak.
    if intent == "di_luar_konteks":
        fallback_intent = _fallback_business_intent(question)
        if fallback_intent:
            intent = fallback_intent
            confidence = intent_result.get("scores", {}).get(fallback_intent, confidence)

    answer: str
    route = ROUTE_BY_INTENT.get(intent, "rag_umum")
    sources: list[dict[str, Any]] = []
    model = "rule-based-guard"
    provider = "local"
    degraded = False
    notice: str | None = None

    if intent == "di_luar_konteks":
        answer = OWNER_REFUSAL_MESSAGE
    else:
        # Fakta live dari PostgreSQL: LLM menyusun satu query SELECT read-only
        # (divalidasi & dijalankan di app/text_to_sql.py). Bila penyusunan query
        # gagal, kembali ke template deterministik agar jawaban tetap dapat disusun.
        # RAG dijalankan paralel agar tidak menambah latensi.
        sql_task = asyncio.create_task(
            build_sql_facts_async(
                question,
                intent,
                previous_question=(
                    previous_question if _looks_like_follow_up(question) else None
                ),
            )
        )
        rag_task = asyncio.create_task(retriever.retrieve(question, top_k=top_k))
        try:
            live_facts = await sql_task
        except LLMError as exc:
            logger.warning(
                "Text-to-SQL gagal (%s); memakai fakta deterministik.", exc.code
            )
            live_facts = await build_facts_async(question, intent)
        rag_sources = await rag_task
        sources = live_facts + rag_sources
        messages = build_owner_messages(
            question,
            intent,
            sources,
            today_date=_today_label(),
            conversation=conversation,
        )
        # Anggaran total jawaban ±80 dtk: sisa waktu dipakai untuk narasi LLM.
        elapsed = time.perf_counter() - started
        narration_timeout = max(20.0, min(40.0, 80.0 - elapsed))
        try:
            llm_result = await chat_completion(
                messages,
                max_tokens=1200,
                model_mode=model_mode,
                deadline=narration_timeout,
            )
            answer = str(llm_result["content"]).strip()
            model = str(llm_result["model"])
            provider = str(llm_result["provider"])
        except LLMError as exc:
            if exc.code == "ai_not_configured" and config.ALLOW_EXTRACTIVE_FALLBACK:
                answer = _extractive_answer(sources)
                model = "extractive-fallback"
                provider = "local"
                degraded = True
                notice = EXTRACTIVE_NOTICE
            else:
                raise

    latency_ms = int((time.perf_counter() - started) * 1000)
    public_sources = _public_sources(sources)

    log_id = history.save_chat(
        question=question,
        intent=intent,
        confidence=confidence,
        route=route,
        answer=answer,
        sources=public_sources,
        model=model,
        provider=provider,
        degraded=degraded,
        latency_ms=latency_ms,
        session_id=session_id,
    )

    mode = (model_mode or "auto").strip().lower()
    if mode in {"dattio", "deepseek", "primary"}:
        mode = "dattio"
    elif mode in {"gemini", "fallback"}:
        mode = "gemini"
    else:
        mode = "auto"

    data: dict[str, Any] = {
        "logId": log_id,
        "sessionId": session_id,
        "intent": intent,
        "confidence": confidence,
        "intentScores": intent_result.get("scores", {}),
        "route": route,
        "answer": answer,
        "sources": public_sources,
        "model": model,
        "modelMode": mode,
        "provider": provider,
        "degraded": degraded,
        "latencyMs": latency_ms,
    }
    if notice:
        data["notice"] = notice
    return data
