"""Text-to-SQL read-only untuk Asisten Bisnis Batik Gupala.

Alur:
1. Skema tabel bisnis yang diizinkan dibaca dari information_schema (di-cache).
2. LLM menulis satu query SELECT untuk menjawab pertanyaan.
3. Query divalidasi: hanya SELECT/WITH, tanpa DDL/DML, tanpa komentar, hanya
   tabel yang diizinkan, satu pernyataan.
4. Query dijalankan pada koneksi PostgreSQL read-only dengan statement_timeout.
5. Hasilnya diubah menjadi potongan konteks "fakta live".

Definisi metrik di prompt disamakan dengan Laporan Keuangan dashboard
(batik-gupala-api/src/lib/reports/financial.js).
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import threading
from datetime import date, datetime, time
from decimal import Decimal
from typing import Any

from . import config
from .business_data import (
    BULAN_NAMA,
    _FEE_SUM_SQL,
    _OMZET_LINE_SQL,
    _UNIT_SQL,
    _VALID_LINE_SQL,
)
from .llm import LLMError, chat_completion

logger = logging.getLogger(__name__)

SOURCE_LABEL = "Database toko PostgreSQL (data live)"
LIVE_SCORE = 1.0
MAX_ROWS = 100
MAX_CONTENT_CHARS = 7000
SQL_TIMEOUT_MS = 8000
# Prompt skema SQL besar; model yang memakai token penalaran bisa butuh puluhan detik.
# Dipakai sebagai anggaran TOTAL (semua provider), bukan per provider.
SQL_LLM_TIMEOUT_SECONDS = 30.0

ALLOWED_TABLES = (
    "pesanan",
    "item_pesanan",
    "sku",
    "katalog_produk",
    "kategori_produk",
    "produk",
    "income_detail",
    "onhold_unsettled",
    "snapshot_onhold",
    "riwayat_penarikan",
    "invoice_iklan",
    "kampanye",
    "pengaturan_toko",
    "ringkasan_pendapatan",
)

# Perintah yang tidak boleh muncul di query hasil LLM.
_FORBIDDEN_KEYWORDS = re.compile(
    r"(?i)\b("
    r"insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|"
    r"vacuum|analyze|comment|merge|reindex|cluster|refresh|set|reset|lock|"
    r"prepare|execute|deallocate|listen|notify|discard|into|commit|rollback|"
    r"savepoint|begin|start|pg_sleep|dblink"
    r")\b"
)
_FORBIDDEN_SCHEMAS = re.compile(r"(?i)\b(pg_catalog|information_schema|pg_toast)\b")
_FORBIDDEN_SYSTEM = re.compile(r"(?i)\bpg_[a-z0-9_]+\b")
_FOR_UPDATE = re.compile(r"(?i)\bfor\s+(no\s+key\s+update|key\s+share|update|share)\b")
_TABLE_REF = re.compile(
    r"(?i)\b(?:from|join)\s+(?:only\s+)?\"?([a-zA-Z_][\w$]*)\"?"
    r"(?:\s*\.\s*\"?([a-zA-Z_][\w$]*)\"?)?"
)
_CTE_NAME = re.compile(
    r"(?i)(?:\bwith|,)\s*([a-zA-Z_][\w$]*)\s+as\s*"
    r"(?:(?:not\s+)?materialized\s*)?\("
)

_SCHEMA_LOCK = threading.Lock()
_SCHEMA_CACHE: dict[str, str] = {}


def _connect():
    if not config.DATABASE_URL:
        raise RuntimeError("DATABASE_URL belum diisi")
    import psycopg

    return psycopg.connect(
        config.DATABASE_URL,
        connect_timeout=4,
        options=(
            f"-c statement_timeout={SQL_TIMEOUT_MS} "
            "-c default_transaction_read_only=on"
        ),
    )


# ---------------------------------------------------------------- skema & cakupan


def _load_schema_text(conn) -> str:
    key = config.DATABASE_URL or ""
    with _SCHEMA_LOCK:
        cached = _SCHEMA_CACHE.get(key)
    if cached:
        return cached

    placeholders = ", ".join(["%s"] * len(ALLOWED_TABLES))
    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT c.relname AS tabel, a.attname AS kolom,
                   format_type(a.atttypid, a.atttypmod) AS tipe,
                   COALESCE(d.description, '') AS komentar
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
            JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
            LEFT JOIN pg_description d ON d.objoid = c.oid AND d.objsubid = a.attnum
            WHERE c.relname IN ({placeholders})
            ORDER BY c.relname, a.attnum
            """,
            ALLOWED_TABLES,
        )
        rows = cur.fetchall()

    by_table: dict[str, list[str]] = {}
    for tabel, kolom, tipe, komentar in rows:
        note = " ".join(str(komentar or "").split())
        if len(note) > 140:
            note = note[:137].rstrip() + "..."
        line = f"  {kolom} {tipe}"
        if note:
            line += f" -- {note}"
        by_table.setdefault(tabel, []).append(line)

    parts = []
    for tabel in ALLOWED_TABLES:
        columns = by_table.get(tabel, [])
        if columns:
            parts.append(f"Tabel {tabel}:\n" + "\n".join(columns))
    schema_text = "\n\n".join(parts)
    with _SCHEMA_LOCK:
        _SCHEMA_CACHE[key] = schema_text
    return schema_text


def _coverage_text(conn) -> str:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT min(waktu_dibuat::date), max(waktu_dibuat::date),
                   count(*) FILTER (WHERE status <> 'Dibatalkan'), count(*)
            FROM pesanan
            """
        )
        row = cur.fetchone()
    if not row or row[0] is None:
        return "Database belum berisi data pesanan."
    awal, akhir, aktif, total = row
    return (
        f"Cakupan data pesanan: {awal.isoformat()} sampai {akhir.isoformat()} "
        f"({int(aktif)} pesanan aktif dari {int(total)} pesanan)."
    )


def _schema_and_coverage() -> tuple[str, str]:
    with _connect() as conn:
        return _load_schema_text(conn), _coverage_text(conn)


# ---------------------------------------------------------------- prompt LLM


def _metric_rules() -> str:
    fee_sum = _FEE_SUM_SQL
    return f"""
DEFINISI METRIK (WAJIB sama dengan Laporan Keuangan dashboard):
- Baris pesanan valid:
  {_VALID_LINE_SQL}
- Omzet = SUM dari ({_OMZET_LINE_SQL}) untuk baris valid saja.
- Unit terjual = SUM dari {_UNIT_SQL} untuk baris valid saja.
- Biaya admin platform per Order ID (fee, nilainya NEGATIF):
  1) Utamakan snapshot Status Pembayaran terbaru:
     SELECT o.id_pesanan, SUM({fee_sum}) AS fee
     FROM onhold_unsettled o
     WHERE o.id_snapshot = (SELECT max(id) FROM snapshot_onhold)
       AND o.id_pesanan IS NOT NULL
     GROUP BY o.id_pesanan
     JANGAN menambahkan filter tanggal (waktu_pemesanan dsb.) pada onhold_unsettled;
     snapshot terbaru sudah mewakili status biaya seluruh pesanan.
  2) Bila tidak ada, pakai Detail pesanan dengan kunci id_transaksi:
     SELECT id_transaksi, SUM(COALESCE(total_biaya,0)) AS fee
     FROM income_detail WHERE id_transaksi IS NOT NULL GROUP BY id_transaksi
     lalu cocokkan income_detail.id_transaksi = pesanan.id_pesanan.
     Jangan memakai income_detail.id_pesanan sebagai kunci.
  3) Bila keduanya tidak ada dan pesanan punya baris valid, estimasi
     -COALESCE(NULLIF(pesanan.nilai_pesanan,0), subtotal_setelah_diskon, 0) * 0.187.
     Pesanan tanpa baris valid (Dibatalkan/Return) tanpa data biaya aktual: fee = 0.
- Revenue = Omzet + SUM(fee)  (fee negatif, jadi revenue = omzet dikurangi biaya admin).
- PENTING: fee dijumlahkan untuk SEMUA pesanan pada periode (termasuk pesanan Dibatalkan
  atau Return yang punya data biaya aktual dari snapshot/income_detail), sedangkan omzet
  hanya dari baris valid. Jangan memfilter daftar fee hanya ke pesanan valid.
- Omzet per produk = SUM ({_OMZET_LINE_SQL}) untuk baris valid, dikelompokkan menurut
  nama produk asli dari Product List: sku.id_produk -> produk.nama (bila kosong,
  sku.nama_produk). Jangan mengelompokkan hanya lewat katalog_produk.motif atau
  kategori_produk, karena dua produk berbeda dapat berbagi motif/kategori. SKU ID
  berbeda dengan produk asli yang sama tetap digabung.
- "Pencairan dana"/"jumlah penyelesaian pembayaran" (income_detail.jumlah_penyelesaian)
  BUKAN revenue; jangan dipakai untuk revenue.

ATURAN TANGGAL:
- Tanggal pesanan memakai pesanan.waktu_dibuat (timestamp WIB, tanpa zona).
  Filter: p.waktu_dibuat::date BETWEEN DATE 'YYYY-MM-DD' AND DATE 'YYYY-MM-DD'.
- income_detail memakai waktu_pembayaran (date); onhold_unsettled memakai waktu_pemesanan.
- Bila pertanyaan menyebut bulan tanpa tahun, pakai tahun berjalan yang diberikan.
"""


SYSTEM_PROMPT_TEMPLATE = """Kamu adalah generator SQL PostgreSQL untuk database toko Batik Gupala.
Tugas: tulis SATU query SELECT yang menjawab PERTANYAAN pengguna.

ATURAN OUTPUT (WAJIB):
- Balas HANYA SQL, satu pernyataan, tanpa penjelasan, tanpa pagar markdown.
- Hanya SELECT atau WITH ... SELECT. Dilarang DDL/DML (INSERT/UPDATE/DELETE/DDL), komentar SQL (-- atau /* */), dan tanda titik koma ganda.
- Hanya boleh memakai tabel berikut: {tables}.
- Jangan memakai schema information_schema, pg_catalog, atau fungsi pg_*.
- Batasi hasil maksimal {max_rows} baris (tambahkan LIMIT).
- Beri alias kolom hasil yang deskriptif dan mudah dibaca, misalnya omzet, revenue, biaya_admin_platform, jumlah_pesanan, jumlah_unit, tanggal, produk.
- Bila pertanyaan tidak dapat dijawab dari tabel di atas, balas:
  SELECT 'DATA_TIDAK_TERSEDIA' AS keterangan;
{metric_rules}
HARI INI: {today}
{coverage}
"""


def _build_messages(
    question: str,
    schema_text: str,
    cover_text: str,
    today_label: str,
    previous_question: str | None,
    error_hint: str | None,
) -> list[dict[str, str]]:
    system = SYSTEM_PROMPT_TEMPLATE.format(
        tables=", ".join(ALLOWED_TABLES),
        max_rows=MAX_ROWS,
        metric_rules=_metric_rules(),
        today=today_label,
        coverage=cover_text,
    )
    user_lines = [f"SKEMA DATABASE:\n{schema_text}"]
    if previous_question:
        user_lines.append(f"PERTANYAAN SEBELUMNYA (konteks lanjutan): {previous_question}")
    if error_hint:
        user_lines.append(
            "QUERY SEBELUMNYA GAGAL. Perbaiki dan tulis ulang query yang valid. "
            f"Kesalahan: {error_hint}"
        )
    user_lines.append(f"PERTANYAAN: {question}")
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": "\n\n".join(user_lines)},
    ]


async def _generate_sql(
    messages: list[dict[str, str]],
    model_mode: str | None,
) -> str:
    result = await chat_completion(
        messages,
        temperature=0,
        max_tokens=4096,
        model_mode=model_mode,
        deadline=SQL_LLM_TIMEOUT_SECONDS,
    )
    return str(result.get("content") or "")


def _extract_sql(text: str) -> str:
    value = (text or "").strip()
    fence = re.search(r"```(?:sql)?\s*(.*?)```", value, re.S | re.I)
    if fence:
        value = fence.group(1)
    match = re.search(r"(?is)\b(select|with)\b", value)
    if match:
        value = value[match.start() :]
    value = value.strip().strip("`").strip()
    while value.endswith(";"):
        value = value[:-1].rstrip()
    return value


# ---------------------------------------------------------------- validasi SQL


def validate_sql(sql: str) -> list[str]:
    """Kembalikan daftar pelanggaran; kosong berarti query lolos validasi."""
    errors: list[str] = []
    text = (sql or "").strip()
    if not text:
        return ["Query kosong."]
    lowered = text.lower()
    if not re.match(r"^(select|with)\b", lowered):
        errors.append("Query harus dimulai dengan SELECT atau WITH.")
    if ";" in text:
        errors.append("Hanya boleh satu pernyataan (tanpa titik koma di tengah).")
    if "--" in text or "/*" in text or "*/" in text:
        errors.append("Komentar SQL tidak diizinkan.")
    forbidden = _FORBIDDEN_KEYWORDS.search(text)
    if forbidden:
        errors.append(f"Kata kunci terlarang: {forbidden.group(1)}.")
    forbidden_schema = _FORBIDDEN_SCHEMAS.search(text)
    if forbidden_schema:
        errors.append(f"Schema terlarang: {forbidden_schema.group(1)}.")
    system_fn = _FORBIDDEN_SYSTEM.search(text)
    if system_fn:
        errors.append(f"Fungsi/objek sistem terlarang: {system_fn.group(0)}.")
    if _FOR_UPDATE.search(text):
        errors.append("Locking (FOR UPDATE/SHARE) tidak diizinkan.")

    cte_names = {name.lower() for name in _CTE_NAME.findall(text)}
    allowed = {name.lower() for name in ALLOWED_TABLES}
    for first, second in _TABLE_REF.findall(text):
        if second:
            schema_name, name = first.lower(), second.lower()
            if schema_name != "public":
                errors.append(f"Schema tidak diizinkan: {schema_name}.")
                continue
        else:
            name = first.lower()
        if name in cte_names or name in allowed:
            continue
        errors.append(f"Tabel tidak diizinkan: {name}.")
    return errors


# ---------------------------------------------------------------- eksekusi


def _json_value(value: Any) -> Any:
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, Decimal):
        number = float(value)
        return int(number) if number.is_integer() else number
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)
    return str(value)


def _execute_sql(sql: str) -> tuple[list[str], list[list[Any]]]:
    wrapped = f"SELECT * FROM (\n{sql}\n) AS hasil LIMIT {MAX_ROWS + 1}"
    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(wrapped)
            columns = [item.name for item in (cur.description or [])]
            rows = cur.fetchall()
    return columns, [[_json_value(value) for value in row] for row in rows]


def _format_cell(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, float):
        return f"{value:.2f}".rstrip("0").rstrip(".")
    return str(value)


def _result_fact(
    columns: list[str],
    rows: list[list[Any]],
    sql: str,
    *,
    truncated: bool,
) -> dict[str, Any]:
    if not rows:
        return {
            "id": "live-sql",
            "title": "Hasil query database live",
            "source": SOURCE_LABEL,
            "content": (
                "Query berhasil dijalankan tetapi tidak ada baris yang cocok di database "
                "untuk pertanyaan ini. Sampaikan bahwa data yang diminta tidak ditemukan."
            ),
            "score": LIVE_SCORE,
            "engine": "postgres-text-to-sql",
            "sql": sql,
        }

    lines = [" | ".join(columns)]
    for row in rows[:MAX_ROWS]:
        lines.append(" | ".join(_format_cell(value) for value in row))
    body = "\n".join(lines)
    if len(body) > MAX_CONTENT_CHARS:
        body = body[: MAX_CONTENT_CHARS - 3].rstrip() + "..."
        truncated = True
    header = f"Hasil query data live ({len(rows)} baris"
    header += ", dipotong)" if truncated else ")"
    content = (
        f"{header}. Kolom dipisah tanda |. Nilai NULL berarti tidak ada data.\n{body}\n"
        "Gunakan angka persis dari hasil ini; jangan menambah atau mengubah nilainya."
    )
    return {
        "id": "live-sql",
        "title": "Hasil query database live",
        "source": SOURCE_LABEL,
        "content": " ".join(content.split()),
        "score": LIVE_SCORE,
        "engine": "postgres-text-to-sql",
        "sql": sql,
    }


def _failure_fact(error: str) -> dict[str, Any]:
    detail = " ".join(str(error or "").split())[:300]
    return {
        "id": "live-sql-gagal",
        "title": "Query data live gagal dijalankan",
        "source": SOURCE_LABEL,
        "content": (
            "Pertanyaan ini tidak dapat dijawab dari database live karena query yang "
            "disusun tidak valid atau gagal dijalankan. "
            f"Detail teknis: {detail}. "
            "Jangan memakai angka dari ringkasan basis pengetahuan lama; sampaikan bahwa "
            "data tersebut belum dapat diambil saat ini."
        ),
        "score": LIVE_SCORE,
        "engine": "postgres-text-to-sql",
    }


# ---------------------------------------------------------------- API publik


async def build_sql_facts_async(
    question: str,
    intent: str,
    *,
    previous_question: str | None = None,
    today: date | None = None,
    model_mode: str | None = None,
) -> list[dict[str, Any]]:
    """Susun dan jalankan query SQL dari LLM, lalu kembalikan fakta live."""
    today = today or date.today()
    today_label = f"{today.day} {BULAN_NAMA[today.month]} {today.year}"
    try:
        schema_text, cover_text = await asyncio.to_thread(_schema_and_coverage)
    except Exception as exc:  # noqa: BLE001 - DB gagal tidak boleh menggagalkan chat
        logger.warning("Skema database live tidak tersedia (%s).", exc)
        return []

    error_hint: str | None = None
    for attempt in range(2):
        messages = _build_messages(
            question,
            schema_text,
            cover_text,
            today_label,
            previous_question,
            error_hint,
        )
        try:
            raw_sql = await _generate_sql(messages, model_mode)
        except LLMError:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.warning("Gagal menyusun SQL (percobaan %s): %s", attempt + 1, exc)
            error_hint = str(exc)[:200]
            continue

        sql = _extract_sql(raw_sql)
        if not sql:
            error_hint = f"Respons model tidak berisi SQL: {raw_sql[:200]}"
            logger.warning("SQL hasil LLM kosong (percobaan %s): %r", attempt + 1, raw_sql[:300])
            continue

        errors = validate_sql(sql)
        if errors:
            error_hint = " ".join(errors)[:400]
            logger.warning("SQL hasil LLM ditolak: %s | SQL: %s", error_hint, sql[:500])
            continue

        try:
            columns, rows = await asyncio.to_thread(_execute_sql, sql)
        except Exception as exc:  # noqa: BLE001
            error_hint = str(exc)[:400]
            logger.warning("SQL gagal dieksekusi: %s | SQL: %s", error_hint, sql[:500])
            continue

        truncated = len(rows) > MAX_ROWS
        return [_result_fact(columns, rows[:MAX_ROWS], sql, truncated=truncated)]

    return [_failure_fact(error_hint or "tidak diketahui")]
