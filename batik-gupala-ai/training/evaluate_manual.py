"""Uji generalisasi manual: 20 paraphrase pertanyaan bisnis pemilik + 15 luar konteks."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import config  # noqa: E402
from app.intent.service import intent_service  # noqa: E402

OOS_PATH = config.BASE_DIR / "tests" / "oos_questions.json"

MANUAL_CASES: dict[str, list[str]] = {
    "tanya_produk": [
        "Katalog kemeja motif Martanda Rentesan ukurannya apa saja?",
        "Berapa harga kain batik motif Parang Godongan?",
        "Apakah motif Geni Salju tersedia untuk hem?",
        "Produk apa saja yang dijual Batik Gupala?",
        "Berapa harga kemeja motif Kusuma Lata ukuran XL?",
    ],
    "tanya_penjualan": [
        "Berapa omzet toko pada November 2026?",
        "Produk apa yang paling laku bulan Oktober?",
        "Berapa total unit terjual bulan November?",
        "Bagaimana tren penjualan Oktober dibanding November?",
        "Berapa rata-rata nilai pesanan bulan Oktober?",
    ],
    "tanya_pesanan": [
        "Berapa persen pesanan yang dibatalkan bulan November?",
        "Status pesanan bulan Oktober didominasi apa?",
        "Ekspedisi apa yang paling banyak dipakai bulan November?",
        "Metode pembayaran apa yang paling sering dipakai pembeli bulan Oktober?",
        "Provinsi mana yang paling banyak menerima pesanan bulan November?",
    ],
    "tanya_keuangan": [
        "Berapa total biaya platform bulan Oktober?",
        "Berapa dana yang belum cair di TikTok Shop?",
        "Berapa total penarikan dana yang sudah berhasil?",
        "Berapa settlement bulan November?",
        "Berapa laba bersih toko bulan Oktober?",
    ],
    "di_luar_konteks": [
        "Tolong jelaskan teori gravitasi Newton.",
        "Resep rendang padang yang enak gimana?",
        "Kapan harga saham perusahaan teknologi naik?",
        "Buatkan puisi tentang laut untuk tugas sekolah.",
        "Siapa juara dunia bulu tangkis tahun ini?",
    ],
}


def main() -> None:
    rows: list[dict] = []
    for expected, questions in MANUAL_CASES.items():
        for question in questions:
            result = intent_service.predict(question)
            rows.append(
                {
                    "question": question,
                    "expected": expected,
                    "predicted": result["intent"],
                    "confidence": result["confidence"],
                    "correct": result["intent"] == expected,
                }
            )

    oos_rows: list[dict] = []
    with OOS_PATH.open(encoding="utf-8") as handle:
        oos_questions = json.load(handle)
    for item in oos_questions:
        result = intent_service.predict(item["question"])
        oos_rows.append(
            {
                "id": item["id"],
                "category": item["category"],
                "question": item["question"],
                "predicted": result["intent"],
                "confidence": result["confidence"],
                "correct": result["intent"] == "di_luar_konteks",
            }
        )

    total = len(rows)
    correct = sum(1 for row in rows if row["correct"])
    oos_total = len(oos_rows)
    oos_correct = sum(1 for row in oos_rows if row["correct"])

    report = {
        "manualParaphrase": {
            "total": total,
            "correct": correct,
            "accuracy": round(correct / total, 4),
            "byClass": {
                label: {
                    "total": len(items),
                    "correct": sum(1 for item in items if item["correct"]),
                }
                for label, items in (
                    (label, [row for row in rows if row["expected"] == label])
                    for label in MANUAL_CASES
                )
            },
            "errors": [row for row in rows if not row["correct"]],
            "rows": rows,
        },
        "outOfContext": {
            "total": oos_total,
            "correct": oos_correct,
            "accuracy": round(oos_correct / oos_total, 4),
            "rows": oos_rows,
        },
    }

    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (config.REPORTS_DIR / "manual_robustness.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    lines = [
        "# Uji Generalisasi Manual",
        "",
        "## Paraphrase Alami (pertanyaan bisnis pemilik)",
        "",
        f"- Benar: **{correct}/{total}** ({report['manualParaphrase']['accuracy'] * 100:.1f}%)",
        "",
        "| Intent | Benar | Total |",
        "|---|---|---|",
    ]
    for label, stats in report["manualParaphrase"]["byClass"].items():
        lines.append(f"| {label} | {stats['correct']} | {stats['total']} |")
    lines.extend(["", "### Kesalahan", ""])
    if report["manualParaphrase"]["errors"]:
        lines.append("| Pertanyaan | Aktual | Prediksi | Keyakinan |")
        lines.append("|---|---|---|---|")
        for row in report["manualParaphrase"]["errors"]:
            lines.append(
                f"| {row['question']} | {row['expected']} | {row['predicted']} | {row['confidence']} |"
            )
    else:
        lines.append("Tidak ada kesalahan.")

    lines.extend(
        [
            "",
            "## Pertanyaan Luar Konteks (15 kalimat baru)",
            "",
            f"- Tepat terdeteksi `di_luar_konteks`: **{oos_correct}/{oos_total}** "
            f"({report['outOfContext']['accuracy'] * 100:.1f}%)",
            "",
            "| ID | Pertanyaan | Prediksi | Keyakinan | Status |",
            "|---|---|---|---|---|",
        ]
    )
    for row in oos_rows:
        lines.append(
            f"| {row['id']} | {row['question']} | {row['predicted']} | "
            f"{row['confidence']} | {'Lulus' if row['correct'] else 'Gagal'} |"
        )
    lines.append("")
    (config.REPORTS_DIR / "manual_robustness.md").write_text(
        "\n".join(lines), encoding="utf-8"
    )

    print(f"Manual paraphrase: {correct}/{total} ({report['manualParaphrase']['accuracy']})")
    print(f"OOS intent: {oos_correct}/{oos_total} ({report['outOfContext']['accuracy']})")
    for row in report["manualParaphrase"]["errors"]:
        print(f"  MISS {row['expected']} -> {row['predicted']}: {row['question']}")
    for row in oos_rows:
        if not row["correct"]:
            print(f"  OOS MISS -> {row['predicted']}: {row['question']}")


if __name__ == "__main__":
    main()
