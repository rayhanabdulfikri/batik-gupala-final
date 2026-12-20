"""Test penjaga angka: nominal di jawaban harus ada di konteks data live."""

from __future__ import annotations

from app.numeric_guard import extract_numbers, unverified_numbers

LIVE = (
    "Hasil query data live (1 baris). Kolom dipisah tanda |. "
    "Nilai NULL berarti tidak ada data. revenue 85931755 "
    "Gunakan angka persis dari hasil ini."
)


def test_extract_numbers_normalizes_indonesian_format():
    """Pemisah ribuan titik dan koma desimal dinormalkan menjadi digit saja."""
    assert extract_numbers("Revenue Rp85.931.755 dari 743 pesanan") == {"85931755"}
    assert extract_numbers("Rp87.178.755,75") == {"8717875575"}
    assert extract_numbers("tahun 2026, 1569 pesanan") == {"1569"}


def test_unverified_numbers_flags_hallucinated_amount():
    """Angka karangan (tidak ada di data live) dilaporkan."""
    answer = "Revenue Oktober 2026 adalah Rp87.178.755,75."
    assert unverified_numbers(answer, LIVE) == ["8717875575"]


def test_unverified_numbers_accepts_amount_from_live_context():
    """Angka yang benar (sesuai data live) tidak dilaporkan."""
    answer = "Revenue Oktober 2026 sebesar Rp85.931.755 dari 743 pesanan."
    assert unverified_numbers(answer, LIVE) == []


def test_unverified_numbers_ignores_small_numbers_and_years():
    """Angka kecil dan tahun tidak dianggap pelanggaran."""
    answer = "Pada 2026, ada 12 pesanan baru dan 3 produk."
    assert unverified_numbers(answer, LIVE) == []
