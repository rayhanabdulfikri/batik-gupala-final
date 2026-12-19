"""Menjalankan 15 pertanyaan luar konteks melalui pipeline /chat dan menyimpan hasilnya.

Pertanyaan di luar konteks bisnis harus:
1. terklasifikasi sebagai `di_luar_konteks`,
2. dirutekan ke `tolak_di_luar_konteks`,
3. dijawab dengan pesan penolakan sopan tanpa memanggil LLM (hemat kuota).
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import config  # noqa: E402
from app.chat import process_chat  # noqa: E402
from app.prompts.chat import OWNER_REFUSAL_MESSAGE  # noqa: E402

OOS_PATH = config.BASE_DIR / "tests" / "oos_questions.json"


async def run() -> dict:
    with OOS_PATH.open(encoding="utf-8") as handle:
        questions = json.load(handle)

    rows: list[dict] = []
    for item in questions:
        result = await process_chat(item["question"])
        passed = (
            result["intent"] == "di_luar_konteks"
            and result["route"] == "tolak_di_luar_konteks"
            and result["answer"] == OWNER_REFUSAL_MESSAGE
            and not result.get("sources")
        )
        rows.append(
            {
                "id": item["id"],
                "category": item["category"],
                "question": item["question"],
                "intent": result["intent"],
                "confidence": result["confidence"],
                "route": result["route"],
                "answer": result["answer"],
                "sources": result.get("sources", []),
                "passed": passed,
            }
        )

    passed_count = sum(1 for row in rows if row["passed"])
    report = {
        "total": len(rows),
        "passed": passed_count,
        "passRate": round(passed_count / len(rows), 4) if rows else 0.0,
        "rows": rows,
    }

    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (config.REPORTS_DIR / "oos_test_results.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    lines = [
        "# Hasil Uji Pertanyaan Luar Konteks",
        "",
        f"Total: **{len(rows)}** pertanyaan — Lulus: **{passed_count}** "
        f"({report['passRate'] * 100:.1f}%)",
        "",
        "Kriteria lulus: intent = `di_luar_konteks`, route = `tolak_di_luar_konteks`, "
        "jawaban = pesan penolakan sopan, dan tidak ada sumber RAG yang dikirim.",
        "",
        "| ID | Kategori | Pertanyaan | Intent | Route | Jawaban Chatbot | Status |",
        "|---|---|---|---|---|---|---|",
    ]
    for row in rows:
        answer = row["answer"].replace("|", "\\|")
        lines.append(
            f"| {row['id']} | {row['category']} | {row['question']} | {row['intent']} | "
            f"`{row['route']}` | {answer} | {'Lulus' if row['passed'] else 'Gagal'} |"
        )
    lines.append("")
    (config.REPORTS_DIR / "oos_test_results.md").write_text(
        "\n".join(lines), encoding="utf-8"
    )
    print(f"OOS pipeline: {passed_count}/{len(rows)} lulus ({report['passRate']})")
    return report


if __name__ == "__main__":
    asyncio.run(run())
