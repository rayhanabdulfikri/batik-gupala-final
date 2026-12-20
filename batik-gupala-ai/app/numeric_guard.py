"""Penjaga angka: pastikan narasi LLM tidak menyebut nominal yang tidak ada di konteks.

Model kecil kadang mengarang nominal walaupun konteks data live sudah diberikan.
Modul ini mengekstrak angka besar (>= 4 digit, bukan tahun) dari jawaban lalu
memastikan setiap angka itu benar-benar muncul di konteks sumber.
"""

from __future__ import annotations

import re

_NUMBER_RE = re.compile(r"\d[\d.,\u00a0]*\d|\d")
_YEAR_MIN = 1900
_YEAR_MAX = 2099
_MIN_DIGITS = 4


def _digits(token: str) -> str:
    return re.sub(r"\D", "", token)


def extract_numbers(text: str) -> set[str]:
    """Kumpulkan angka besar dalam teks sebagai digit tanpa pemisah.

    Nominal seperti "Rp85.931.755" menjadi "85931755"; tahun (1900-2099) dan
    angka kecil (< 4 digit) diabaikan agar tidak menimbulkan salah tuduh.
    """
    found: set[str] = set()
    for match in _NUMBER_RE.findall(text or ""):
        digits = _digits(match)
        if len(digits) < _MIN_DIGITS:
            continue
        if len(digits) == 4 and _YEAR_MIN <= int(digits) <= _YEAR_MAX:
            continue
        found.add(digits)
    return found


def unverified_numbers(answer: str, context: str) -> list[str]:
    """Angka di jawaban yang tidak ditemukan di konteks (urut menaik)."""
    allowed = extract_numbers(context)
    return sorted(extract_numbers(answer) - allowed)
