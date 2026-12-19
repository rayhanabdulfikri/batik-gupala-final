"""Pipeline asisten bisnis internal: intent -> routing -> RAG -> LLM -> riwayat."""

from __future__ import annotations

import logging
import time
from typing import Any

from . import config, history
from .intent.service import intent_service
from .llm import LLMError, chat_completion
from .prompts.chat import OWNER_REFUSAL_MESSAGE, build_owner_messages
from .rag.retriever import retriever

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
) -> dict[str, Any]:
    started = time.perf_counter()
    question = text.strip()

    intent_result = intent_service.predict(question)
    intent = intent_result["intent"]
    confidence = intent_result["confidence"]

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
        sources = await retriever.retrieve(question, top_k=top_k)
        messages = build_owner_messages(question, intent, sources)
        try:
            llm_result = await chat_completion(messages, model_mode=model_mode)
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
