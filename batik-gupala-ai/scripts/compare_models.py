"""Bandingkan jawaban LLM Dattio AI (DeepSeek) vs Gemini pada pertanyaan bisnis yang sama.

Menjalankan pipeline /chat penuh (intent + RAG pgvector + LLM) untuk setiap mode,
lalu menyimpan perbandingan ke reports/model_comparison.md dan .json.
"""

from __future__ import annotations

import asyncio
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import config  # noqa: E402
from app.chat import process_chat  # noqa: E402

QUESTIONS: list[str] = [
    "Berapa penjualan bulan November 2026?",
    "Produk apa yang paling laku bulan Oktober 2026?",
    "Berapa persen pesanan yang dibatalkan bulan November 2026?",
    "Berapa total biaya platform bulan Oktober 2026?",
    "Berapa dana yang belum cair di TikTok Shop?",
    "Berapa laba bersih bulan Oktober 2026?",
]

MODES = [("dattio", "Dattio AI (DeepSeek)"), ("gemini", "Gemini")]


async def run() -> None:
    results: list[dict] = []
    for mode, label in MODES:
        for question in QUESTIONS:
            started = time.perf_counter()
            entry: dict = {"mode": mode, "label": label, "question": question}
            try:
                data = await process_chat(question, model_mode=mode)
                entry.update(
                    {
                        "ok": True,
                        "intent": data.get("intent"),
                        "route": data.get("route"),
                        "model": data.get("model"),
                        "provider": data.get("provider"),
                        "answer": data.get("answer"),
                        "latencyMs": data.get("latencyMs"),
                        "sources": [item.get("id") for item in data.get("sources", [])],
                    }
                )
            except Exception as exc:  # noqa: BLE001 - laporkan kegagalan apa adanya
                entry.update(
                    {
                        "ok": False,
                        "error": str(exc),
                        "errorCode": getattr(exc, "code", type(exc).__name__),
                        "latencyMs": int((time.perf_counter() - started) * 1000),
                    }
                )
            results.append(entry)
            status = "OK" if entry["ok"] else f"GAGAL ({entry.get('errorCode')})"
            print(f"[{label}] {status} | {entry['latencyMs']} ms | {question}")

    output_json = config.REPORTS_DIR / "model_comparison.json"
    output_md = config.REPORTS_DIR / "model_comparison.md"
    output_json.parent.mkdir(parents=True, exist_ok=True)
    output_json.write_text(json.dumps({"results": results}, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [
        "# Perbandingan Model LLM: Dattio AI (DeepSeek) vs Gemini",
        "",
        "Pertanyaan yang sama dikirim ke pipeline `/chat` (intent + RAG pgvector) dengan mode model berbeda.",
        "",
        "| No | Pertanyaan | Mode | Model | Status | Latensi (ms) |",
        "|---|---|---|---|---|---|",
    ]
    for index, item in enumerate(results, start=1):
        status = "OK" if item["ok"] else f"Gagal: {item.get('errorCode', 'error')}"
        lines.append(
            f"| {index} | {item['question']} | {item['label']} | `{item.get('model', '-')}` | {status} | {item['latencyMs']} |"
        )
    lines.append("")
    for item in results:
        lines.append(f"## [{item['label']}] {item['question']}")
        lines.append("")
        if item["ok"]:
            lines.append(f"- Model: `{item.get('model')}` | Provider: `{item.get('provider')}` | Latensi: {item.get('latencyMs')} ms")
            lines.append(f"- Intent: `{item.get('intent')}` | Route: `{item.get('route')}`")
            lines.append("")
            lines.append(item.get("answer", ""))
        else:
            lines.append(f"GAGAL: `{item.get('errorCode')}` — {item.get('error')}")
        lines.append("")

    output_md.write_text("\n".join(lines), encoding="utf-8")
    print(f"Laporan disimpan ke {output_md} dan {output_json}")


if __name__ == "__main__":
    asyncio.run(run())
