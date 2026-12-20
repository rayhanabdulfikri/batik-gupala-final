"""Fakta bisnis LIVE dari PostgreSQL untuk Asisten Bisnis Batik Gupala.

Modul ini menjalankan query agregasi READ-ONLY ke database toko (DATABASE_URL,
database yang sama dengan Back-End Express) tepat saat pertanyaan pengguna masuk,
lalu mengubah hasilnya menjadi potongan konteks bergaya RAG.

Tujuannya melengkapi basis pengetahuan statis (pgvector) agar Asisten dapat menjawab
pertanyaan yang butuh data terbaru maupun rincian harian, misalnya:
- "tanggal berapa produk terlaris?"
- "penjualan 15 November 2026 berapa?"
- "dana yang belum cair berapa?"
- "produk terlaris Oktober 2026?"

Semua query hanya SELECT dan koneksi di-set read-only + statement timeout.
"""

from __future__ import annotations

import asyncio
import logging
import re
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

from . import config

logger = logging.getLogger(__name__)

SOURCE_LABEL = "Database toko PostgreSQL (data live)"
LIVE_SCORE = 1.0

# Definisi metrik mengikuti Laporan Keuangan dashboard
# (batik-gupala-api/src/lib/reports/financial.js):
# - Omzet = subtotal setelah diskon penjual untuk baris pesanan yang tidak
#   Dibatalkan dan bukan Return/Refund.
# - Biaya admin platform = 41 komponen potongan platform per pesanan
#   (snapshot Status Pembayaran terbaru > Detail pesanan income_detail >
#   estimasi 18,7% bila belum ada data biaya).
# - Revenue = Omzet - biaya admin platform.
_OMZET_LINE_SQL = (
    "(COALESCE(i.subtotal_sebelum_diskon, 0) - COALESCE(i.diskon_penjual, 0))"
)
_VALID_LINE_SQL = (
    "NOT (p.status = 'Dibatalkan' "
    "OR COALESCE(i.jenis_batal_retur, '') ~* '(return|retur|refund|pengembalian)' "
    "OR (COALESCE(i.jenis_batal_retur, '') ~* '(cancel|batal)' "
    "AND p.status <> 'Dibatalkan'))"
)
_UNIT_SQL = "(COALESCE(i.jumlah, 0) - COALESCE(i.jumlah_retur, 0))"
_ESTIMATE_FEE_RATE = 0.187

# 41 komponen biaya platform TikTok Shop, sama dengan PLATFORM_FEE_COMPONENTS
# di Back-End (batik-gupala-api/src/lib/importers/fees.js).
_FEE_COLUMNS = (
    "estimasi_komisi_platform",
    "biaya_layanan_pre_order",
    "biaya_layanan_mall",
    "estimasi_biaya_pembayaran",
    "biaya_cicilan_kartu_kredit",
    "ongkir_ditalangi_logistik",
    "ongkir_penggantian",
    "ongkir_penukaran",
    "ongkir_ditanggung_platform",
    "ongkir_ditanggung_pembeli",
    "pengembalian_ongkir_pembeli",
    "ongkir_pengembalian_barang",
    "subsidi_ongkir",
    "biaya_kirim_horison_plus",
    "biaya_layanan_logistik",
    "penggantian_biaya_asuransi",
    "estimasi_komisi_afiliasi",
    "komisi_mitra_afiliasi",
    "komisi_iklan_toko_afiliasi",
    "deposit_komisi_afiliasi",
    "pengembalian_komisi_afiliasi",
    "komisi_iklan_mitra_afiliasi",
    "biaya_bebas_ongkir",
    "komisi_dinamis",
    "biaya_growth_xtra",
    "biaya_khusus_live",
    "biaya_growth_xtra_super",
    "biaya_pemrosesan_pesanan",
    "biaya_program_eams",
    "biaya_crazy_deal_flash_sale",
    "biaya_dilayani_tokopedia",
    "biaya_penanganan_tokopedia",
    "biaya_program_paylater",
    "biaya_campaign",
    "biaya_penginstalan",
    "pph_pasal_22",
    "biaya_khusus_platform",
    "biaya_iklan_gmv_max",
    "voucher_gmv_max",
    "layanan_terkelola_pajak",
    "layanan_terkelola_per_pesanan",
)
_FEE_SUM_SQL = " + ".join(f"COALESCE(o.{col}, 0)" for col in _FEE_COLUMNS)

# CTE biaya platform per pesanan: status pembayaran (snapshot terbaru) diutamakan,
# lalu Detail pesanan (income_detail), lalu estimasi 18,7% untuk pesanan valid.
_ORDER_FEE_CTES_SQL = f"""
    per_order AS (
        SELECT l.id_pesanan,
               min(l.tanggal) AS tanggal,
               bool_or(l.valid) AS ada_valid,
               max(l.order_amount) AS order_amount,
               max(l.net) AS some_net
        FROM lines l
        GROUP BY 1
    ),
    fee_u AS (
        SELECT o.id_pesanan AS id_order,
               sum({_FEE_SUM_SQL}) AS fee
        FROM onhold_unsettled o
        WHERE o.id_snapshot = (SELECT max(id) FROM snapshot_onhold)
          AND o.id_pesanan IN (SELECT id_pesanan FROM lines)
        GROUP BY 1
    ),
    fee_e AS (
        SELECT d.id_transaksi AS id_order,
               sum(COALESCE(d.total_biaya, 0)) AS fee
        FROM income_detail d
        WHERE d.id_transaksi IN (SELECT id_pesanan FROM lines)
        GROUP BY 1
    ),
    order_fee AS (
        SELECT o.tanggal,
               CASE WHEN u.fee IS NOT NULL THEN u.fee
                    WHEN e.fee IS NOT NULL THEN e.fee
                    WHEN o.ada_valid THEN -COALESCE(NULLIF(o.order_amount, 0), o.some_net, 0)
                         * {_ESTIMATE_FEE_RATE}
                    ELSE 0 END AS fee
        FROM per_order o
        LEFT JOIN fee_u u ON u.id_order = o.id_pesanan
        LEFT JOIN fee_e e ON e.id_order = o.id_pesanan
    )
"""

_PRODUCT_LABEL_SQL = (
    "regexp_replace(btrim(COALESCE(NULLIF(pr.nama, ''), NULLIF(s.nama_produk, ''), 'Produk')), "
    "'\\s+', ' ', 'g')"
)

_JOIN_DIMENSI_SQL = """
    LEFT JOIN sku s ON s.id_sku = i.id_sku
    LEFT JOIN produk pr ON pr.id_produk = s.id_produk
"""

BULAN_NAMA = {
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

BULAN_SINGKAT = {
    1: "Jan",
    2: "Feb",
    3: "Mar",
    4: "Apr",
    5: "Mei",
    6: "Jun",
    7: "Jul",
    8: "Agu",
    9: "Sep",
    10: "Okt",
    11: "Nov",
    12: "Des",
}

BULAN_KODE = {
    "januari": 1, "jan": 1, "january": 1,
    "februari": 2, "feb": 2, "february": 2,
    "maret": 3, "mar": 3, "march": 3,
    "april": 4, "apr": 4,
    "mei": 5, "may": 5,
    "juni": 6, "jun": 6, "june": 6,
    "juli": 7, "jul": 7, "july": 7,
    "agustus": 8, "agu": 8, "agt": 8, "aug": 8, "august": 8,
    "september": 9, "sep": 9, "sept": 9,
    "oktober": 10, "okt": 10, "oct": 10, "october": 10,
    "november": 11, "nov": 11, "nop": 11,
    "desember": 12, "des": 12, "dec": 12, "december": 12,
}

HARI_NAMA = {
    0: "Senin",
    1: "Selasa",
    2: "Rabu",
    3: "Kamis",
    4: "Jumat",
    5: "Sabtu",
    6: "Minggu",
}


@dataclass(frozen=True)
class Period:
    """Rentang tanggal yang diminta pengguna."""

    start: date
    end: date
    label: str
    single_day: bool = False


# ---------------------------------------------------------------- format angka


def _rupiah(value: Any, *, decimals: bool = False) -> str:
    number = float(value or 0)
    sign = "-" if number < 0 else ""
    number = abs(number)
    if decimals:
        text = f"{number:,.2f}"
        text = text.replace(",", "_").replace(".", ",").replace("_", ".")
    else:
        text = f"{number:,.0f}".replace(",", ".")
    return f"{sign}Rp{text}"


def _angka(value: Any) -> str:
    return f"{int(round(float(value or 0))):,}".replace(",", ".")


def _tanggal(value: date) -> str:
    return f"{value.day} {BULAN_NAMA[value.month]} {value.year}"


def _tanggal_lengkap(value: date) -> str:
    return f"{HARI_NAMA[value.weekday()]}, {_tanggal(value)}"


def _bulan_label(value: date) -> str:
    return f"{BULAN_NAMA[value.month]} {value.year}"


def _short_product_name(name: Any) -> str:
    """Nama produk ringkas seperti tabel Ranking produk dashboard.

    Nama lengkap tetap dipakai untuk pengelompokan; bagian deskripsi umum dipotong
    hanya untuk tampilan.
    """
    clean = " ".join(str(name or "").split())
    if not clean:
        return clean
    match = re.search(
        r"\s+(baju|kemeja|blouse|atasan|dress|celana|pakaian)\b",
        clean,
        flags=re.IGNORECASE,
    )
    if match and match.start() > 0:
        return clean[: match.start()].rstrip(" -").strip()
    return clean


def _order_mix_text(pesanan: int, valid: int, batal: int, retur: int) -> str:
    return (
        f"{_angka(pesanan)} pesanan total ({_angka(valid)} valid, "
        f"{_angka(batal)} dibatalkan, {_angka(retur)} return/refund)"
    )


# ---------------------------------------------------------------- parsing periode


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    start = date(year, month, 1)
    if month == 12:
        next_start = date(year + 1, 1, 1)
    else:
        next_start = date(year, month + 1, 1)
    return start, next_start - timedelta(days=1)


def _find_month(text: str) -> tuple[int, int] | None:
    """Kembalikan (posisi, nomor bulan) untuk nama bulan paling awal di teks."""
    best: tuple[int, int] | None = None
    for name, number in BULAN_KODE.items():
        match = re.search(rf"\b{name}\b", text)
        if match and (best is None or match.start() < best[0]):
            best = (match.start(), number)
    return best


def parse_period(question: str, today: date | None = None) -> Period | None:
    """Deteksi rentang tanggal dari pertanyaan berbahasa Indonesia.

    Mengembalikan None bila pertanyaan tidak menyebut periode tertentu.
    """
    text = (question or "").lower()
    today = today or date.today()

    # 1) Rentang relatif.
    if "hari ini" in text:
        return Period(today, today, f"hari ini ({_tanggal(today)})", True)
    if "kemarin" in text:
        value = today - timedelta(days=1)
        return Period(value, value, f"kemarin ({_tanggal(value)})", True)
    if "minggu ini" in text or "pekan ini" in text:
        start = today - timedelta(days=today.weekday())
        return Period(start, today, f"minggu ini ({_tanggal(start)}–{_tanggal(today)})")
    if "bulan ini" in text:
        start, end = _month_bounds(today.year, today.month)
        return Period(start, min(end, today), f"bulan ini ({_bulan_label(today)})")
    if "bulan lalu" in text or "bulan kemarin" in text:
        first = today.replace(day=1) - timedelta(days=1)
        start, end = _month_bounds(first.year, first.month)
        return Period(start, end, f"bulan lalu ({_bulan_label(first)})")
    if "tahun ini" in text:
        return Period(date(today.year, 1, 1), today, f"tahun ini ({today.year})")

    # 2) Tanggal ISO lengkap: 2026-11-15.
    match = re.search(r"\b(20\d{2})-(\d{1,2})-(\d{1,2})\b", text)
    if match:
        try:
            value = date(int(match.group(1)), int(match.group(2)), int(match.group(3)))
            return Period(value, value, _tanggal_lengkap(value), True)
        except ValueError:
            pass

    # 3) Tanggal gaya Indonesia: 15/11/2026 atau 15-11-2026.
    match = re.search(r"\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b", text)
    if match:
        try:
            value = date(int(match.group(3)), int(match.group(2)), int(match.group(1)))
            return Period(value, value, _tanggal_lengkap(value), True)
        except ValueError:
            pass

    year_match = re.search(r"\b(20\d{2})\b", text)
    month_info = _find_month(text)

    # 4) Tanggal + nama bulan: "15 November 2026", "tanggal 3 Oktober".
    if month_info is not None:
        position, month = month_info
        before = text[:position]
        day_match = re.search(r"(?:tanggal\s+)?(?<!\d)(\d{1,2})\s*$", before)
        year = int(year_match.group(1)) if year_match else today.year
        if day_match:
            day = int(day_match.group(1))
            try:
                value = date(year, month, day)
                return Period(value, value, _tanggal_lengkap(value), True)
            except ValueError:
                pass
        start, end = _month_bounds(year, month)
        return Period(start, end, _bulan_label(start))

    # 5) Hanya tahun: "tahun 2026".
    if year_match and re.search(r"\b(19|20)\d{2}\b", text):
        year = int(year_match.group(1))
        return Period(date(year, 1, 1), date(year, 12, 31), f"tahun {year}")

    return None


def _clamp(period: Period, bounds: tuple[date, date]) -> Period | None:
    start, end = max(period.start, bounds[0]), min(period.end, bounds[1])
    if start > end:
        return None
    if start == period.start and end == period.end:
        return period
    label = _tanggal_lengkap(start) if start == end and period.single_day else (
        f"{_tanggal(start)}–{_tanggal(end)}"
    )
    return Period(start, end, label, period.single_day)


# ---------------------------------------------------------------- akses database


def _connect():
    if not config.DATABASE_URL:
        raise RuntimeError("DATABASE_URL belum diisi")
    import psycopg

    return psycopg.connect(
        config.DATABASE_URL,
        connect_timeout=4,
        options="-c statement_timeout=8000 -c default_transaction_read_only=on",
    )


def _fetch(conn, sql: str, params: tuple | None = None) -> list[tuple]:
    with conn.cursor() as cur:
        cur.execute(sql, params or ())
        return cur.fetchall() if cur.description else []


def _data_bounds(conn) -> tuple[date, date] | None:
    rows = _fetch(
        conn,
        """
        SELECT min(waktu_dibuat::date), max(waktu_dibuat::date)
        FROM pesanan
        WHERE status <> 'Dibatalkan'
        """,
    )
    if not rows or rows[0][0] is None:
        return None
    return rows[0][0], rows[0][1]


# ---------------------------------------------------------------- potongan fakta


def _fact(fact_id: str, title: str, content: str) -> dict[str, Any]:
    return {
        "id": f"live-{fact_id}",
        "title": title,
        "source": SOURCE_LABEL,
        "content": " ".join(content.split()),
        "score": LIVE_SCORE,
        "engine": "postgres-live",
    }


def _coverage_fact(conn) -> dict[str, Any]:
    rows = _fetch(
        conn,
        """
        SELECT date_trunc('month', waktu_dibuat)::date AS bulan,
               min(waktu_dibuat::date) AS awal,
               max(waktu_dibuat::date) AS akhir,
               count(*) FILTER (WHERE status <> 'Dibatalkan') AS aktif,
               count(*) AS total
        FROM pesanan
        GROUP BY 1
        ORDER BY 1
        """,
    )
    lines: list[str] = []
    for bulan, awal, akhir, aktif, total in rows:
        label = _bulan_label(bulan)
        per_month_end = _month_bounds(bulan.year, bulan.month)[1]
        kelengkapan = "lengkap" if akhir >= per_month_end else f"baru sampai {_tanggal(akhir)}"
        lines.append(
            f"{label}: {_angka(aktif)} pesanan aktif dari {_angka(total)} pesanan, "
            f"data {_tanggal(awal)}–{_tanggal(akhir)} ({kelengkapan})"
        )
    awal_semua = _tanggal(rows[0][1])
    akhir_semua = _tanggal(rows[-1][2])
    content = (
        f"Cakupan data pesanan di database toko: {awal_semua} sampai {akhir_semua}. "
        f"Rincian per bulan: {'; '.join(lines)}. "
        "Pertanyaan tentang tanggal/periode di luar cakupan ini tidak dapat dijawab "
        "karena datanya belum ada di database."
    )
    return _fact("cakupan-data", "Cakupan data pesanan di database", content)


def _no_data_fact(period: Period) -> dict[str, Any]:
    return _fact(
        "periode-kosong",
        f"Data {period.label} belum tersedia",
        f"Tidak ada data pesanan pada {period.label} di database toko. "
        "Sampaikan ke pengguna bahwa data periode tersebut belum tersedia dan "
        "sebutkan cakupan data yang ada pada fakta cakupan data.",
    )


def _sales_daily_rows(
    conn,
    start: date | None = None,
    end: date | None = None,
) -> list[tuple[date, int, int, int, int, float, float, float]]:
    """Omzet, biaya admin platform, dan revenue per tanggal (definisi Laporan Keuangan)."""
    date_clause = ""
    params: tuple[Any, ...] = ()
    if start is not None and end is not None:
        date_clause = "WHERE p.waktu_dibuat::date BETWEEN %s AND %s"
        params = (start, end)
    return _fetch(
        conn,
        f"""
        WITH lines AS (
            SELECT p.id_pesanan,
                   p.status AS status,
                   p.waktu_dibuat::date AS tanggal,
                   COALESCE(p.nilai_pesanan, 0) AS order_amount,
                   COALESCE(i.subtotal_setelah_diskon, 0) AS net,
                   CASE WHEN {_VALID_LINE_SQL} THEN {_OMZET_LINE_SQL} ELSE 0 END AS omzet,
                   CASE WHEN {_VALID_LINE_SQL} THEN {_UNIT_SQL} ELSE 0 END AS unit,
                   {_VALID_LINE_SQL} AS valid
            FROM pesanan p
            JOIN item_pesanan i ON i.id_pesanan = p.id_pesanan
            {date_clause}
        ),
        {_ORDER_FEE_CTES_SQL},
        sales_order AS (
            SELECT tanggal,
                   id_pesanan,
                   COALESCE(sum(omzet), 0) AS omzet,
                   COALESCE(sum(unit), 0) AS unit,
                   bool_or(status = 'Dibatalkan') AS batal,
                   bool_or(NOT valid AND status <> 'Dibatalkan') AS retur
            FROM lines
            GROUP BY 1, 2
        ),
        sales AS (
            SELECT tanggal,
                   count(*) AS pesanan,
                   count(*) FILTER (WHERE NOT batal AND NOT retur) AS pesanan_valid,
                   count(*) FILTER (WHERE batal) AS pesanan_batal,
                   count(*) FILTER (WHERE NOT batal AND retur) AS pesanan_retur,
                   COALESCE(sum(omzet), 0) AS omzet,
                   COALESCE(sum(unit), 0) AS unit
            FROM sales_order
            GROUP BY 1
        ),
        fees AS (
            SELECT tanggal, COALESCE(sum(fee), 0) AS fee
            FROM order_fee
            GROUP BY 1
        )
        SELECT s.tanggal, s.pesanan::int, s.pesanan_valid::int,
               s.pesanan_batal::int, s.pesanan_retur::int,
               s.omzet, s.unit, -COALESCE(f.fee, 0) AS biaya_platform
        FROM sales s
        LEFT JOIN fees f ON f.tanggal = s.tanggal
        ORDER BY 1
        """,
        params,
    )


def _monthly_sales_fact(conn) -> dict[str, Any]:
    rows = _sales_daily_rows(conn)
    per_bulan: dict[date, dict[str, float]] = {}
    for (
        tanggal,
        pesanan,
        pesanan_valid,
        pesanan_batal,
        pesanan_retur,
        omzet,
        unit,
        biaya,
    ) in rows:
        awal_bulan = tanggal.replace(day=1)
        bucket = per_bulan.setdefault(
            awal_bulan,
            {
                "pesanan": 0,
                "pesanan_valid": 0,
                "pesanan_batal": 0,
                "pesanan_retur": 0,
                "omzet": 0.0,
                "unit": 0.0,
                "biaya": 0.0,
            },
        )
        bucket["pesanan"] += int(pesanan)
        bucket["pesanan_valid"] += int(pesanan_valid)
        bucket["pesanan_batal"] += int(pesanan_batal)
        bucket["pesanan_retur"] += int(pesanan_retur)
        bucket["omzet"] += float(omzet)
        bucket["unit"] += float(unit)
        bucket["biaya"] += float(biaya)
    parts = [
        f"{_bulan_label(bulan)}: omzet {_rupiah(nilai['omzet'])}, "
        f"biaya admin platform {_rupiah(nilai['biaya'])}, "
        f"revenue {_rupiah(nilai['omzet'] - nilai['biaya'])} dari "
        f"{_order_mix_text(int(nilai['pesanan']), int(nilai['pesanan_valid']), int(nilai['pesanan_batal']), int(nilai['pesanan_retur']))} "
        f"dan {_angka(nilai['unit'])} unit terjual"
        for bulan, nilai in sorted(per_bulan.items())
    ]
    content = (
        "Penjualan per bulan dari database dengan definisi Laporan Keuangan "
        "(omzet = subtotal setelah diskon penjual untuk baris valid, tanpa pesanan "
        "Dibatalkan dan Return/Refund; revenue = omzet dikurangi biaya admin platform "
        "41 komponen): "
        + "; ".join(parts)
        + "."
    )
    return _fact("penjualan-bulanan", "Penjualan per bulan (database)", content)


def _daily_sales_fact(conn, period: Period) -> dict[str, Any]:
    rows = _sales_daily_rows(conn, period.start, period.end)
    if not rows:
        return _fact(
            "penjualan-harian",
            f"Penjualan harian {period.label}",
            f"Tidak ada transaksi penjualan pada {period.label} di database.",
        )

    total_omzet = sum(float(row[5]) for row in rows)
    total_biaya = sum(float(row[7]) for row in rows)
    total_unit = sum(float(row[6]) for row in rows)
    total_pesanan = sum(int(row[1]) for row in rows)
    total_valid = sum(int(row[2]) for row in rows)
    total_batal = sum(int(row[3]) for row in rows)
    total_retur = sum(int(row[4]) for row in rows)
    lines = [
        f"{tanggal.day} {BULAN_SINGKAT[tanggal.month]}: omzet {_rupiah(omzet)}, "
        f"biaya admin platform {_rupiah(biaya)}, revenue {_rupiah(float(omzet) - float(biaya))}, "
        f"{_order_mix_text(int(pesanan), int(pesanan_valid), int(pesanan_batal), int(pesanan_retur))}, "
        f"{_angka(unit)} unit"
        for (
            tanggal,
            pesanan,
            pesanan_valid,
            pesanan_batal,
            pesanan_retur,
            omzet,
            unit,
            biaya,
        ) in rows
    ]
    terbaik = max(rows, key=lambda row: float(row[5]) - float(row[7]))
    hari_total: dict[int, float] = {}
    for tanggal, _, _, _, _, omzet, _, biaya in rows:
        hari_total[tanggal.weekday()] = hari_total.get(tanggal.weekday(), 0) + float(omzet) - float(biaya)
    hari_tersibuk = max(hari_total.items(), key=lambda item: item[1])
    content = (
        f"Total {period.label}: omzet {_rupiah(total_omzet)}, "
        f"biaya admin platform {_rupiah(total_biaya)}, "
        f"revenue {_rupiah(total_omzet - total_biaya)}, "
        f"{_order_mix_text(total_pesanan, total_valid, total_batal, total_retur)}, "
        f"{_angka(total_unit)} unit terjual. "
        f"Rincian penjualan harian: {'; '.join(lines)}. "
        f"Revenue harian tertinggi pada {_tanggal_lengkap(terbaik[0])} "
        f"dengan revenue {_rupiah(float(terbaik[5]) - float(terbaik[7]))}. "
        f"Hari paling ramai secara akumulasi: {HARI_NAMA[hari_tersibuk[0]]} "
        f"(total revenue {_rupiah(hari_tersibuk[1])})."
    )
    return _fact(
        "penjualan-harian",
        f"Rincian penjualan harian {period.label}",
        content,
    )


def _top_days_fact(conn) -> dict[str, Any]:
    rows = sorted(
        _sales_daily_rows(conn),
        key=lambda row: float(row[5]) - float(row[7]),
        reverse=True,
    )[:10]
    lines = [
        f"{_tanggal_lengkap(tanggal)}: omzet {_rupiah(omzet)}, "
        f"biaya admin platform {_rupiah(biaya)}, "
        f"revenue {_rupiah(float(omzet) - float(biaya))} "
        f"({_order_mix_text(int(pesanan), int(pesanan_valid), int(pesanan_batal), int(pesanan_retur))}, "
        f"{_angka(unit)} unit)"
        for (
            tanggal,
            pesanan,
            pesanan_valid,
            pesanan_batal,
            pesanan_retur,
            omzet,
            unit,
            biaya,
        ) in rows
    ]
    content = (
        "Sepuluh tanggal dengan revenue tertinggi sepanjang data: "
        + "; ".join(lines)
        + "."
    )
    return _fact("tanggal-terbaik", "Tanggal dengan revenue tertinggi", content)


def _top_products_fact(
    conn,
    start: date | None,
    end: date | None,
    label: str,
) -> tuple[dict[str, Any], list[tuple[str, float]]]:
    where = [_VALID_LINE_SQL]
    params: list[Any] = []
    if start and end:
        where.append("p.waktu_dibuat::date BETWEEN %s AND %s")
        params.extend([start, end])
    rows = _fetch(
        conn,
        f"""
        SELECT {_PRODUCT_LABEL_SQL} AS produk,
               COALESCE(sum({_OMZET_LINE_SQL}), 0) AS omzet,
               COALESCE(sum({_UNIT_SQL}), 0) AS unit
        FROM pesanan p
        JOIN item_pesanan i ON i.id_pesanan = p.id_pesanan
        {_JOIN_DIMENSI_SQL}
        WHERE {' AND '.join(where)}
        GROUP BY 1
        ORDER BY omzet DESC
        LIMIT 8
        """,
        tuple(params),
    )
    if not rows:
        return (
            _fact(
                "produk-terlaris",
                f"Produk terlaris {label}",
                f"Tidak ada data penjualan produk pada {label}.",
            ),
            [],
        )
    lines = [
        f"{index}. {_short_product_name(produk)}: omzet {_rupiah(omzet)}, {_angka(unit)} unit"
        for index, (produk, omzet, unit) in enumerate(rows, start=1)
    ]
    content = (
        f"Produk terlaris pada {label} (urut omzet = subtotal setelah diskon penjual, "
        f"sebelum potongan platform; nama produk asli Product List): {'; '.join(lines)}."
    )
    ranking = [(row[0], float(row[1])) for row in rows[:5]]
    return (
        _fact("produk-terlaris", f"Produk terlaris {label}", content),
        ranking,
    )


def _mentioned_product_labels(conn, question: str) -> list[str]:
    """Nama produk asli (Product List) bila pertanyaan menyebut motifnya."""
    rows = _fetch(
        conn,
        """
        SELECT DISTINCT motif
        FROM katalog_produk
        WHERE motif IS NOT NULL AND motif <> '' AND motif <> 'Motif Lainnya'
        """,
    )
    lower = (question or "").lower()
    matches = [row[0] for row in rows if row[0].lower() in lower]
    if not matches:
        return []
    motif = max(matches, key=len)
    label_rows = _fetch(
        conn,
        """
        SELECT DISTINCT regexp_replace(
                   btrim(COALESCE(NULLIF(pr.nama, ''), NULLIF(s.nama_produk, ''), 'Produk')),
                   '\\s+', ' ', 'g'
               )
        FROM katalog_produk k
        JOIN sku s ON s.seller_sku = k.seller_sku
        LEFT JOIN produk pr ON pr.id_produk = s.id_produk
        WHERE k.motif = %s
        """,
        (motif,),
    )
    return [row[0] for row in label_rows if row[0]]


def _product_best_days_fact(
    conn,
    start: date | None,
    end: date | None,
    label: str,
    ranking: list[tuple[str, float]],
) -> dict[str, Any] | None:
    if not ranking:
        return None
    where = [_VALID_LINE_SQL]
    params: list[Any] = []
    if start and end:
        where.append("p.waktu_dibuat::date BETWEEN %s AND %s")
        params.extend([start, end])
    produk_list = [name for name, _ in ranking]
    params.append(produk_list)
    rows = _fetch(
        conn,
        f"""
        SELECT {_PRODUCT_LABEL_SQL} AS produk,
               p.waktu_dibuat::date AS tanggal,
               COALESCE(sum({_OMZET_LINE_SQL}), 0) AS omzet,
               COALESCE(sum({_UNIT_SQL}), 0) AS unit
        FROM pesanan p
        JOIN item_pesanan i ON i.id_pesanan = p.id_pesanan
        {_JOIN_DIMENSI_SQL}
        WHERE {' AND '.join(where)}
          AND {_PRODUCT_LABEL_SQL} = ANY(%s)
        GROUP BY 1, 2
        ORDER BY produk, omzet DESC
        """,
        tuple(params),
    )
    best: dict[str, tuple[date, float, float]] = {}
    for produk, tanggal, omzet, unit in rows:
        current = best.get(produk)
        if current is None or float(omzet) > current[1]:
            best[produk] = (tanggal, float(omzet), float(unit))
    if not best:
        return None
    ordered = [produk for produk, _ in ranking if produk in best]
    ordered.extend(produk for produk in best if produk not in ordered)
    lines = [
        f"{_short_product_name(produk)}: puncak pada {_tanggal_lengkap(best[produk][0])} "
        f"(omzet {_rupiah(best[produk][1])}, {_angka(best[produk][2])} unit)"
        for produk in ordered
    ]
    content = (
        f"Tanggal penjualan tertinggi per produk pada {label}: "
        + "; ".join(lines)
        + "."
    )
    return _fact(
        "tanggal-produk-terlaris",
        f"Tanggal puncak penjualan per produk ({label})",
        content,
    )


def _order_status_fact(
    conn,
    start: date | None,
    end: date | None,
    label: str,
) -> dict[str, Any]:
    where = []
    params: list[Any] = []
    if start and end:
        where.append("waktu_dibuat::date BETWEEN %s AND %s")
        params.extend([start, end])
    clause = f"WHERE {' AND '.join(where)}" if where else ""

    rows = _fetch(
        conn,
        f"SELECT status, count(*) FROM pesanan {clause} GROUP BY 1 ORDER BY 2 DESC",
        tuple(params),
    )
    total = sum(int(row[1]) for row in rows)
    batal = sum(int(row[1]) for row in rows if row[0] == "Dibatalkan")
    status_text = "; ".join(f"{status}: {_angka(count)}" for status, count in rows)
    tingkat = (batal / total * 100) if total else 0.0
    tingkat_text = f"{tingkat:.2f}".replace(".", ",")
    content = (
        f"Status pesanan pada {label}: total {_angka(total)} pesanan. "
        f"Rincian status: {status_text}. "
        f"Tingkat pembatalan {tingkat_text}% ({_angka(batal)} pesanan dibatalkan)."
    )
    return _fact("status-pesanan", f"Status pesanan {label}", content)


def _finance_fact(
    conn,
    start: date | None,
    end: date | None,
    label: str,
) -> dict[str, Any]:
    where = []
    params: list[Any] = []
    if start and end:
        where.append("waktu_pembayaran BETWEEN %s AND %s")
        params.extend([start, end])
    clause = f"WHERE {' AND '.join(where)}" if where else ""
    rows = _fetch(
        conn,
        f"""
        SELECT jenis_transaksi,
               count(*) AS transaksi,
               COALESCE(sum(jumlah_penyelesaian), 0) AS penyelesaian,
               COALESCE(sum(total_pendapatan), 0) AS pendapatan,
               COALESCE(sum(total_biaya), 0) AS biaya,
               COALESCE(sum(biaya_komisi_platform), 0) AS komisi
        FROM income_detail
        {clause}
        GROUP BY 1
        ORDER BY 3 DESC
        """,
        tuple(params),
    )
    if not rows:
        return _fact(
            "keuangan",
            f"Pencairan dana platform {label}",
            f"Belum ada data pencairan dana platform (income_detail) pada {label}.",
        )
    lines = [
        f"{jenis}: {_angka(transaksi)} transaksi, jumlah penyelesaian pembayaran "
        f"{_rupiah(penyelesaian)}, pendapatan sebelum potongan {_rupiah(pendapatan)}, "
        f"total potongan platform {_rupiah(abs(float(biaya)))}, "
        f"komisi platform {_rupiah(abs(float(komisi)))}"
        for jenis, transaksi, penyelesaian, pendapatan, biaya, komisi in rows
    ]
    content = (
        f"Pencairan dana platform (file Pendapatan TikTok Shop, dikelompokkan menurut "
        f"waktu pembayaran) pada {label}: "
        + "; ".join(lines)
        + ". Jumlah penyelesaian pembayaran adalah dana bersih yang dicairkan platform "
        "dan tidak sama dengan revenue Laporan Keuangan. Revenue dihitung dari fakta "
        "penjualan bulanan sebagai omzet dikurangi biaya admin platform."
    )
    return _fact("keuangan", f"Pencairan dana platform {label}", content)


def _unsettled_fact(conn) -> dict[str, Any]:
    rows = _fetch(
        conn,
        """
        SELECT count(*) AS transaksi,
               COALESCE(sum(estimasi_jumlah_penyelesaian), 0) AS settlement,
               COALESCE(sum(estimasi_komisi_platform), 0) AS komisi,
               COALESCE(sum(total_pendapatan), 0) AS pendapatan,
               min(waktu_pemesanan) AS awal,
               max(waktu_pemesanan) AS akhir
        FROM onhold_unsettled
        WHERE id_snapshot = (SELECT max(id) FROM snapshot_onhold)
        """,
    )
    if not rows or int(rows[0][0]) == 0:
        return _fact(
            "dana-belum-cair",
            "Dana belum cair (onhold/unsettled)",
            "Tidak ada transaksi dana tertahan (onhold/unsettled) pada snapshot terbaru.",
        )
    transaksi, settlement, komisi, pendapatan, awal, akhir = rows[0]
    rentang = (
        f", rentang pemesanan {_tanggal(awal)}–{_tanggal(akhir)}"
        if awal and akhir
        else ""
    )
    content = (
        f"Dana belum cair (onhold/unsettled) pada snapshot terbaru: "
        f"{_angka(transaksi)} transaksi dengan estimasi settlement {_rupiah(settlement)}, "
        f"estimasi komisi platform {_rupiah(abs(float(komisi)))}, "
        f"estimasi pendapatan {_rupiah(pendapatan)}{rentang}."
    )
    return _fact("dana-belum-cair", "Dana belum cair (onhold/unsettled)", content)


# ---------------------------------------------------------------- perakit fakta


_FINANCE_HINTS = (
    "cair",
    "dana",
    "komisi",
    "biaya",
    "pendapatan",
    "settlement",
    "penarikan",
    "refund",
    "pengembalian dana",
)


def _select_facts(conn, question: str, intent: str) -> list[dict[str, Any]]:
    bounds = _data_bounds(conn)
    if bounds is None:
        return []
    today = date.today()
    requested = parse_period(question, today)
    period = _clamp(requested, bounds) if requested else None

    if requested is not None and period is None:
        # Periode yang ditanya berada di luar cakupan data: beri fakta eksplisit
        # agar Asisten tidak menjawab dengan data periode lain.
        return [_coverage_fact(conn), _no_data_fact(requested)]

    facts: list[dict[str, Any]] = [_coverage_fact(conn), _monthly_sales_fact(conn)]

    if period is not None:
        facts.append(_daily_sales_fact(conn, period))
        start, end, label = period.start, period.end, period.label
    else:
        facts.append(_top_days_fact(conn))
        start, end, label = None, None, "seluruh data"

    products_fact, ranking = _top_products_fact(conn, start, end, label)
    facts.append(products_fact)
    for product_label in _mentioned_product_labels(conn, question):
        if all(name != product_label for name, _ in ranking):
            ranking.append((product_label, 0.0))
    best_days = _product_best_days_fact(conn, start, end, label, ranking[:6])
    if best_days is not None:
        facts.append(best_days)

    want_orders = intent == "tanya_pesanan" or period is not None
    if want_orders:
        facts.append(_order_status_fact(conn, start, end, label))

    lower = (question or "").lower()
    want_finance = intent == "tanya_keuangan" or any(
        hint in lower for hint in _FINANCE_HINTS
    )
    if want_finance:
        facts.append(_finance_fact(conn, start, end, label))
        facts.append(_unsettled_fact(conn))

    return facts


# ---------------------------------------------------------------- API publik


def build_facts(question: str, intent: str) -> list[dict[str, Any]]:
    """Ambil fakta live dari database; kosong bila database tidak dapat diakses."""
    try:
        with _connect() as conn:
            return _select_facts(conn, question, intent)
    except Exception as exc:  # noqa: BLE001 - kegagalan DB tidak boleh menggagalkan chat
        logger.warning("Fakta database live tidak tersedia (%s).", exc)
        return []


async def build_facts_async(question: str, intent: str) -> list[dict[str, Any]]:
    """Versi async agar query database tidak memblokir event loop FastAPI."""
    return await asyncio.to_thread(build_facts, question, intent)
