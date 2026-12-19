from __future__ import annotations

from datetime import date

import pytest

from app import business_data


FIXED_TODAY = date(2026, 12, 19)


def test_parse_period_month_and_year():
    period = business_data.parse_period("Produk terlaris Oktober 2026?", FIXED_TODAY)
    assert period is not None
    assert period.start == date(2026, 10, 1)
    assert period.end == date(2026, 10, 31)
    assert period.single_day is False


def test_parse_period_month_without_year_uses_current_year():
    period = business_data.parse_period("penjualan november", FIXED_TODAY)
    assert period is not None
    assert (period.start, period.end) == (date(2026, 11, 1), date(2026, 11, 30))


def test_parse_period_single_day():
    period = business_data.parse_period("berapa penjualan 15 November 2026?", FIXED_TODAY)
    assert period is not None
    assert period.start == period.end == date(2026, 11, 15)
    assert period.single_day is True


def test_parse_period_iso_date():
    period = business_data.parse_period("data 2026-10-12", FIXED_TODAY)
    assert period is not None
    assert period.start == period.end == date(2026, 10, 12)


def test_parse_period_relative_phrases():
    today_period = business_data.parse_period("penjualan hari ini", FIXED_TODAY)
    assert today_period is not None
    assert today_period.start == today_period.end == FIXED_TODAY

    last_month = business_data.parse_period("penjualan bulan lalu", FIXED_TODAY)
    assert last_month is not None
    assert (last_month.start, last_month.end) == (
        date(2026, 11, 1),
        date(2026, 11, 30),
    )


def test_parse_period_none_when_no_period_mentioned():
    assert business_data.parse_period("tanggal berapa produk terlaris", FIXED_TODAY) is None
    assert business_data.parse_period("dana yang belum cair?", FIXED_TODAY) is None


def test_live_facts_include_daily_and_best_date():
    """Integrasi ringan ke PostgreSQL; dilewati bila database tidak tersedia."""
    facts = business_data.build_facts("tanggal berapa produk terlaris", "tanya_penjualan")
    if not facts:
        pytest.skip("Database PostgreSQL tidak dapat diakses pada environment ini.")
    ids = {item["id"] for item in facts}
    assert "live-cakupan-data" in ids
    assert "live-penjualan-bulanan" in ids
    assert "live-tanggal-produk-terlaris" in ids
    best_day = next(item for item in facts if item["id"] == "live-tanggal-produk-terlaris")
    assert "puncak pada" in best_day["content"]


def test_monthly_fact_uses_financial_report_definition():
    """Revenue = omzet - biaya admin platform, sama dengan Laporan Keuangan."""
    facts = business_data.build_facts("berapa revenue Oktober 2026?", "tanya_keuangan")
    if not facts:
        pytest.skip("Database PostgreSQL tidak dapat diakses pada environment ini.")
    monthly = next(item for item in facts if item["id"] == "live-penjualan-bulanan")
    assert "omzet" in monthly["content"]
    assert "biaya admin platform" in monthly["content"]
    assert "revenue" in monthly["content"]
    assert "return/refund" in monthly["content"].lower()
