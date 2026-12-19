#!/usr/bin/env python3
"""Import data TikTok Shop ke PostgreSQL sesuai schema.sql Gupala Business Hub.

Mode aman:
  python import_gupala_postgres.py --dry-run
  python import_gupala_postgres.py

Letakkan file Excel di folder data_raw/ (atau berikan --data-dir).
Kredensial dibaca dari environment atau file .env sederhana di folder script.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import defaultdict
from datetime import date, datetime, time
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any, Iterable

import pandas as pd

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DATA_DIR = BASE_DIR / "data_raw"
BATCH_SIZE = 500

# Header wajib dipakai untuk mengenali jenis file, bukan hanya mengandalkan nama file.
ORDER_REQUIRED = {
    "Order ID", "Order Status", "SKU ID", "Seller SKU", "Quantity", "Created Time"
}
PRODUCT_REQUIRED = {"Nama", "ID Produk", "Rentang GMV", "GMV"}
INCOME_REQUIRED = {
    "ID Pesanan/Penyesuaian", "Jenis transaksi", "Waktu pembayaran pesanan",
    "Jumlah penyelesaian pembayaran", "Total Pendapatan", "Total Biaya"
}
INVOICE_REQUIRED = {"Invoice No.", "Issue date", "Invoice amount (w/ tax)"}
ONHOLD_REQUIRED = {
    "Jenis transaksi", "ID Pesanan/Penyesuaian", "Estimasi jumlah penyelesaian pembayaran",
    "ID SKU", "Jumlah", "Total Pendapatan"
}

# Kolom biaya di sheet Onhold yang memiliki kolom tersendiri di schema.sql.
ONHOLD_COST_MAP = {
    "Estimasi komisi platform": "estimasi_komisi_platform",
    "Biaya layanan pre-order": "biaya_layanan_pre_order",
    "Biaya layanan Mall": "biaya_layanan_mall",
    "Estimasi biaya pembayaran": "estimasi_biaya_pembayaran",
    "Credit card installment - Handling fee": "biaya_cicilan_kartu_kredit",
    "Ongkir yang ditalangi penyedia jasa logistik": "ongkir_ditalangi_logistik",
    "Ongkir penggantian (ditanggung pembeli)": "ongkir_penggantian",
    "Ongkir penukaran (ditanggung pembeli)": "ongkir_penukaran",
    "Ongkir yang ditanggung platform": "ongkir_ditanggung_platform",
    "Ongkir yang ditanggung pembeli": "ongkir_ditanggung_pembeli",
    "Pengembalian ongkir yang dibayar pembeli": "pengembalian_ongkir_pembeli",
    "Ongkir pengembalian barang (yang ditanggung pembeli)": "ongkir_pengembalian_barang",
    "Subsidi ongkir": "subsidi_ongkir",
    "Biaya pengiriman sesuai jarak dari Program Horison+": "biaya_kirim_horison_plus",
    "Biaya layanan logistik": "biaya_layanan_logistik",
    "Penggantian biaya asuransi": "penggantian_biaya_asuransi",
    "Estimasi komisi afiliasi": "estimasi_komisi_afiliasi",
    "Komisi mitra afiliasi": "komisi_mitra_afiliasi",
    "Komisi Iklan Toko afiliasi": "komisi_iklan_toko_afiliasi",
    "Deposit komisi afiliasi": "deposit_komisi_afiliasi",
    "Pengembalian dana komisi afiliasi": "pengembalian_komisi_afiliasi",
    "Komisi iklan toko Mitra Afiliasi": "komisi_iklan_mitra_afiliasi",
    "Biaya layanan Program Bebas Ongkir": "biaya_bebas_ongkir",
    "Komisi dinamis": "komisi_dinamis",
    "Biaya layanan Program Growth Xtra": "biaya_growth_xtra",
    "Biaya layanan Khusus LIVE": "biaya_khusus_live",
    "Biaya layanan Growth Xtra Program Super": "biaya_growth_xtra_super",
    "Biaya pemrosesan pesanan": "biaya_pemrosesan_pesanan",
    "Biaya layanan Program EAMS": "biaya_program_eams",
    "Biaya layanan Brands Crazy Deal/Flash Sale": "biaya_crazy_deal_flash_sale",
    "Biaya Dilayani Tokopedia": "biaya_dilayani_tokopedia",
    "Biaya penanganan Dilayani Tokopedia": "biaya_penanganan_tokopedia",
    "Biaya program PayLater": "biaya_program_paylater",
    "Biaya sumber daya campaign": "biaya_campaign",
    "Biaya layanan penginstalan": "biaya_penginstalan",
    "PPh Pasal 22 dipungut": "pph_pasal_22",
    "Biaya layanan khusus platform": "biaya_khusus_platform",
    "Biaya iklan GMV Max": "biaya_iklan_gmv_max",
    "Voucher GMV Max": "voucher_gmv_max",
    "Program layanan terkelola (Pajak penjualan)": "layanan_terkelola_pajak",
    "Program layanan terkelola (Biaya per pesanan)": "layanan_terkelola_per_pesanan",
}

# Komponen biaya income yang sudah mempunyai kolom tetap. Sisanya disimpan ke JSONB biaya_lain.
INCOME_FIXED_FEE_HEADERS = {
    "Biaya komisi platform", "Biaya layanan pre-order", "Ongkir",
    "Ongkir yang ditalangi penyedia jasa logistik", "Ongkir yang ditanggung platform",
    "Ongkir yang ditanggung pembeli", "Pengembalian ongkir yang dibayar pembeli",
    "Ongkir pengembalian barang (yang ditanggung pembeli)", "Biaya layanan logistik",
    "Komisi Afiliasi", "Komisi Iklan Toko afiliasi", "Komisi dinamis",
    "Biaya layanan Program Growth Xtra", "Biaya pemrosesan pesanan", "PPh Pasal 22 dipungut",
}

PRODUCT_SOURCES = [
    "Semua", "LIVE penjual", "Video penjual", "Afiliasi", "Kartu produk penjual"
]

# Field standar pada tabel performa_produk -> nama header sumber.
PRODUCT_METRICS_TOTAL = {
    "gmv": "GMV",
    "pesanan": "Pesanan",
    "pesanan_sku": "Pesanan SKU",
    "unit_terjual": "Produk terjual",
    "est_pembeli": "Est. pembeli",
    "aov": "AOV (pesanan SKU)",
    "pengembalian_dana": "Pengembalian dana",
    "impresi_produk": "Impresi produk",
    "klik_produk": "Klik produk",
    "ctr": "CTR",
    "tambah_keranjang": "Jumlah tambahkan ke keranjang",
    "persen_tambah_keranjang": "Persentase tambahkan ke keranjang",
    "ctor": "CTOR (pesanan SKU)",
    "impresi_unik": "Impresi produk unik",
    "klik_unik": "Klik unik",
    "ctr_unik": "CTR unik",
    "pembeli_tambah_keranjang": "Pembeli yang menambahkan ke keranjang",
    "persen_atc_unik": "Persentase ATC unik",
    "ctor_unik": "CTOR unik (pesanan SKU)",
}
PRODUCT_METRICS_SOURCE = {
    "gmv": "Perolehan GMV",
    "pesanan": "Pesanan teratribusi",
    "pesanan_sku": "Pesanan SKU teratribusi",
    "unit_terjual": "Produk terjual dengan atribusi",
    "est_pembeli": "Est. pembeli",
    "aov": "AOV (pesanan SKU teratribusi)",
    "pengembalian_dana": None,
    "impresi_produk": "Impresi produk",
    "klik_produk": "Klik produk",
    "ctr": "CTR",
    "tambah_keranjang": "Jumlah tambahkan ke keranjang",
    "persen_tambah_keranjang": "Persentase tambahkan ke keranjang",
    "ctor": "CTOR (pesanan SKU)",
    "impresi_unik": "Impresi produk unik",
    "klik_unik": "Klik unik",
    "ctr_unik": "CTR unik",
    "pembeli_tambah_keranjang": "Pembeli yang menambahkan ke keranjang",
    "persen_atc_unik": "Persentase ATC unik",
    "ctor_unik": "CTOR unik (pesanan SKU)",
}


def load_dotenv(path: Path) -> None:
    """Baca .env sederhana; nilai environment yang sudah ada tidak ditimpa."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def clean_text(value: Any) -> str | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    s = str(value).strip()
    if s.lower() in {"", "nan", "none", "null", "-", "/", "nat"}:
        return None
    return re.sub(r"\s+", " ", s)


def clean_id(value: Any) -> str | None:
    s = clean_text(value)
    if s is None:
        return None
    # Hindari suffix .0 bila ID sempat dibaca Excel sebagai angka.
    if re.fullmatch(r"\d+\.0", s):
        s = s[:-2]
    return s


def parse_decimal(value: Any, *, percent: bool = False) -> Decimal | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if isinstance(value, Decimal):
        return value
    if isinstance(value, (int, float)):
        try:
            return Decimal(str(value))
        except InvalidOperation:
            return None
    s = str(value).strip()
    if s.lower() in {"", "nan", "none", "-", "/"}:
        return None
    s = s.replace("Rp", "").replace("IDR", "").replace("%", "").replace(" ", "")
    s = re.sub(r"[^0-9,.-]", "", s)
    if not s or s in {"-", ".", ","}:
        return None
    # Produk list memakai Rp466.671.698, sedangkan persentase memakai 5.10%.
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        tail = s.rsplit(",", 1)[-1]
        if percent or len(tail) <= 2:
            s = s.replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "." in s and not percent:
        # Titik berkelompok tiga digit adalah pemisah ribuan; selain itu desimal.
        if re.fullmatch(r"-?\d{1,3}(?:\.\d{3})+", s):
            s = s.replace(".", "")
    try:
        return Decimal(s)
    except InvalidOperation:
        return None


def parse_int(value: Any, default: int | None = None) -> int | None:
    n = parse_decimal(value)
    if n is None:
        return default
    try:
        return int(n)
    except (ValueError, OverflowError):
        return default


def parse_date(value: Any) -> date | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    s = str(value).strip()
    if s.lower() in {"", "nan", "none", "-", "/"}:
        return None
    for fmt in ("%Y/%m/%d", "%Y-%m-%d", "%d/%m/%Y", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M:%S"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    try:
        parsed = pd.to_datetime(s, errors="coerce", dayfirst=True)
        return None if pd.isna(parsed) else parsed.date()
    except Exception:
        return None


def parse_datetime(value: Any) -> datetime | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=None)
    if isinstance(value, date):
        return datetime.combine(value, time.min)
    s = str(value).strip()
    if s.lower() in {"", "nan", "none", "-", "/"}:
        return None
    for fmt in (
        "%d/%m/%Y %H:%M:%S", "%Y/%m/%d %H:%M:%S",
        "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S",
        "%Y/%m/%d", "%Y-%m-%d", "%d/%m/%Y",
    ):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            pass
    try:
        parsed = pd.to_datetime(s, errors="coerce", dayfirst=True)
        return None if pd.isna(parsed) else parsed.to_pydatetime().replace(tzinfo=None)
    except Exception:
        return None


def normalize_province(value: Any) -> str | None:
    s = clean_text(value)
    if not s:
        return None
    mapping = {
        "west java": "Jawa Barat", "central java": "Jawa Tengah", "east java": "Jawa Timur",
        "jakarta": "DKI Jakarta", "dki jakarta": "DKI Jakarta", "yogyakarta": "DI Yogyakarta",
        "special region of yogyakarta": "DI Yogyakarta", "di yogyakarta": "DI Yogyakarta",
        "north sumatra": "Sumatera Utara", "south sumatra": "Sumatera Selatan",
        "west sumatra": "Sumatera Barat", "riau islands": "Kepulauan Riau",
        "bangka belitung islands": "Kepulauan Bangka Belitung", "west kalimantan": "Kalimantan Barat",
        "east kalimantan": "Kalimantan Timur", "south kalimantan": "Kalimantan Selatan",
        "central kalimantan": "Kalimantan Tengah", "north kalimantan": "Kalimantan Utara",
        "south sulawesi": "Sulawesi Selatan", "north sulawesi": "Sulawesi Utara",
        "central sulawesi": "Sulawesi Tengah", "southeast sulawesi": "Sulawesi Tenggara",
        "west sulawesi": "Sulawesi Barat", "north maluku": "Maluku Utara",
        "west nusa tenggara": "Nusa Tenggara Barat", "east nusa tenggara": "Nusa Tenggara Timur",
    }
    return mapping.get(s.lower(), s.title())


def normalize_city(value: Any) -> str | None:
    s = clean_text(value)
    if not s:
        return None
    s = re.sub(r"\s+(?:regency|city)$", "", s, flags=re.I).strip()
    s = re.sub(r"^(?:kabupaten kota|kota administrasi|kab\.?|kabupaten|kota)\s+", "", s, flags=re.I).strip()
    directions = {"west": "Barat", "east": "Timur", "north": "Utara", "south": "Selatan", "central": "Tengah", "southeast": "Tenggara"}
    match = re.match(r"^(west|east|north|south|central|southeast)\s+(.+)$", s, flags=re.I)
    if match:
        return f"{match.group(2).strip().title()} {directions[match.group(1).lower()]}"
    return s.title()


def classify_order(row: pd.Series) -> tuple[str, str]:
    status = (clean_text(row.get("Order Status")) or "").lower()
    sub = (clean_text(row.get("Order Substatus")) or "").lower()
    kind = (clean_text(row.get("Cancelation/Return Type")) or "").lower()
    if status == "dibatalkan" or sub == "dibatalkan" or "cancel" in kind or "batal" in kind:
        return "Batal", "Phase 1 - Batal"
    if "return" in kind or "refund" in kind or "retur" in kind:
        return "Retur / Refund", "Retur"
    if status == "selesai" and sub in {"selesai", ""} and not kind:
        return "Selesai", "Phase 3 - Selesai"
    if status in {"perlu dikirim", "dikirim"} or sub in {
        "menunggu pengambilan", "menunggu pengiriman", "sedang transit", "terkirim"
    }:
        phase = "Phase 2 - Pengiriman" if (status == "dikirim" or sub in {"sedang transit", "terkirim"}) else "Phase 1 - Proses Kirim"
        return "Sedang Berjalan", phase
    return "Lainnya", "Perlu Dicek"


def find_files(data_dir: Path, pattern: str) -> list[Path]:
    return sorted([p for p in data_dir.glob(pattern) if p.is_file()], key=lambda p: p.name.lower())


def excel_sheets(path: Path) -> list[str]:
    return pd.ExcelFile(path).sheet_names


def check_header(df: pd.DataFrame, required: set[str]) -> list[str]:
    return sorted(required - {str(c).strip() for c in df.columns})


def clean_duplicate_header(value: Any) -> str:
    """Hilangkan suffix .1 dari nama kolom duplikat pandas tanpa merusak 'Est.' atau desimal."""
    return re.sub(r"\.\d+$", "", str(value).strip())


def db_connect():
    try:
        import psycopg2
    except ImportError as exc:
        raise RuntimeError("Paket psycopg2-binary belum terpasang. Jalankan: pip install psycopg2-binary") from exc
    dsn = os.getenv("DATABASE_URL")
    if dsn:
        return psycopg2.connect(dsn)
    required = ["PGDATABASE", "PGUSER", "PGPASSWORD"]
    missing = [k for k in required if not os.getenv(k)]
    if missing:
        raise RuntimeError("Environment PostgreSQL belum lengkap: " + ", ".join(missing) + ". Isi .env atau environment variable.")
    return psycopg2.connect(
        host=os.getenv("PGHOST", "localhost"),
        port=os.getenv("PGPORT", "5432"),
        dbname=os.environ["PGDATABASE"],
        user=os.environ["PGUSER"],
        password=os.environ["PGPASSWORD"],
        connect_timeout=10,
    )


def upsert_many(cur, table: str, columns: list[str], rows: list[tuple], conflict_cols: list[str], update_cols: list[str] | None = None, page_size: int = BATCH_SIZE) -> int:
    if not rows:
        return 0
    from psycopg2.extras import execute_values
    cols_sql = ", ".join('"' + c + '"' for c in columns)
    conflict_sql = ", ".join('"' + c + '"' for c in conflict_cols)
    if update_cols:
        update_sql = ", ".join(f'"{c}" = EXCLUDED."{c}"' for c in update_cols)
        action = f"DO UPDATE SET {update_sql}"
    else:
        action = "DO NOTHING"
    query = f'INSERT INTO "{table}" ({cols_sql}) VALUES %s ON CONFLICT ({conflict_sql}) {action}'
    execute_values(cur, query, rows, page_size=page_size)
    return len(rows)


def add_import_log(cur, kind: str, path: Path, accepted: int, duplicates: int, rejected: int,
                   rejected_rows: list[tuple[str, int, str]] | None = None,
                   error: str | None = None, quality: dict | None = None) -> int:
    status = "Gagal" if accepted == 0 and rejected > 0 else ("Sebagian" if rejected > 0 else "Selesai")
    from psycopg2.extras import Json
    cur.execute(
        """INSERT INTO riwayat_impor
           (jenis, nama_file, ukuran_byte, diterima, duplikat, ditolak, status, pesan_galat, kualitas)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
        (kind, path.name, path.stat().st_size if path.exists() else None,
         accepted, duplicates, rejected, status, error, Json(quality or {}))
    )
    import_id = cur.fetchone()[0]
    if rejected_rows:
        cur.executemany(
            "INSERT INTO baris_ditolak_impor (id_impor, sheet, nomor_baris, alasan) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING",
            [(import_id, sheet or "", int(row_no), reason) for sheet, row_no, reason in rejected_rows]
        )
    return import_id


def fail_file_log(conn, kind: str, path: Path, message: str, rejected: int = 1) -> None:
    try:
        with conn:
            with conn.cursor() as cur:
                add_import_log(cur, kind, path, 0, 0, rejected, [("", 1, message)], message, {"header_valid": False})
    except Exception as exc:
        print(f"  Gagal menulis riwayat_impor untuk {path.name}: {exc}")


def product_name_lookup(cur) -> dict[str, str]:
    cur.execute("SELECT id_produk, nama FROM produk")
    result = {}
    for pid, name in cur.fetchall():
        if name:
            result[re.sub(r"\s+", " ", str(name)).strip().casefold()] = str(pid)
    return result


def category_for_sku(seller_sku: str | None, product_category: str | None) -> str | None:
    if seller_sku:
        prefix = seller_sku.split("-", 1)[0].strip().upper()
        if prefix in {"KMJ", "HEM", "KAIN"}:
            return prefix
    label = (product_category or "").strip().casefold()
    return {"kemeja": "KMJ", "hem": "HEM", "kain": "KAIN"}.get(label)


def import_product_list(conn, path: Path) -> dict:
    sheets = excel_sheets(path)
    if "Sheet1" not in sheets:
        raise ValueError(f"Sheet1 tidak ditemukan. Sheet yang ada: {sheets}")
    raw_top = pd.read_excel(path, sheet_name="Sheet1", header=None, nrows=1, dtype=str)
    meta = clean_text(raw_top.iat[0, 0] if raw_top.shape[1] else None) or ""
    match = re.search(r"(\d{2}/\d{2}/\d{4})\s*~\s*(\d{2}/\d{2}/\d{4})", meta)
    if not match:
        raise ValueError("Periode analisis pada sel A1 tidak ditemukan; format yang diharapkan DD/MM/YYYY~DD/MM/YYYY.")
    start_date = parse_date(match.group(1))
    end_date = parse_date(match.group(2))
    if not start_date or not end_date:
        raise ValueError("Tanggal periode Product List tidak valid.")
    df = pd.read_excel(path, sheet_name="Sheet1", header=3, dtype=str)
    missing = check_header(df, PRODUCT_REQUIRED)
    if missing:
        raise ValueError("Kolom wajib Product List hilang: " + ", ".join(missing))
    group_row = pd.read_excel(path, sheet_name="Sheet1", header=None, skiprows=2, nrows=1, dtype=str).iloc[0]
    group_values = group_row.tolist()
    # Forward-fill label kelompok untuk file Excel yang menggunakan sel merge.
    current = None
    for i, val in enumerate(group_values):
        v = clean_text(val)
        if v:
            current = v
        group_values[i] = current
    missing_groups = [source for source in PRODUCT_SOURCES if source not in group_values]
    if missing_groups:
        raise ValueError("Kelompok sumber Product List tidak lengkap: " + ", ".join(missing_groups))

    valid = 0
    rejected = 0
    reject_rows: list[tuple[str, int, str]] = []
    product_rows = []
    performances = []
    metric_by_source = {}
    # Cari indeks kolom metric dalam setiap kelompok berdasarkan nama header (posisi Excel dipertahankan).
    for source in PRODUCT_SOURCES:
        indices = [i for i, g in enumerate(group_values) if g == source]
        mapping = PRODUCT_METRICS_TOTAL if source == "Semua" else PRODUCT_METRICS_SOURCE
        metric_indices = {}
        for field, header in mapping.items():
            if header is None:
                continue
            found = next((i for i in indices if i < len(df.columns) and clean_duplicate_header(df.columns[i]) == header), None)
            if found is not None:
                metric_indices[field] = found
        metric_by_source[source] = (indices, metric_indices, mapping)

    with conn:
        with conn.cursor() as cur:
            # Catat katalog produk terlebih dahulu agar FK performance valid.
            for i, row in df.iterrows():
                name = clean_text(row.get("Nama"))
                pid = clean_id(row.get("ID Produk"))
                if not pid or not name:
                    rejected += 1
                    reject_rows.append(("Sheet1", int(i) + 5, "ID Produk atau Nama kosong"))
                    continue
                valid += 1
                product_rows.append((pid, name, clean_text(row.get("Rentang GMV"))))
            upsert_many(cur, "produk", ["id_produk", "nama", "rentang_gmv"], product_rows,
                        ["id_produk"], ["nama", "rentang_gmv"])

            cur.execute("""INSERT INTO laporan_produk
                (periode_mulai, periode_selesai, jumlah_hari, nama_file, nama_sheet, jumlah_kolom, peringatan_skema)
                VALUES (%s,%s,%s,%s,%s,%s,%s)
                ON CONFLICT (periode_mulai, periode_selesai) DO UPDATE SET
                  jumlah_hari=EXCLUDED.jumlah_hari, nama_file=EXCLUDED.nama_file,
                  nama_sheet=EXCLUDED.nama_sheet, jumlah_kolom=EXCLUDED.jumlah_kolom,
                  peringatan_skema=EXCLUDED.peringatan_skema
                RETURNING id""",
                (start_date, end_date, (end_date - start_date).days + 1, path.name,
                 "Sheet1", len(df.columns), None if len(df.columns) == 175 else f"Jumlah kolom {len(df.columns)}, schema sumber biasanya 175."))
            report_id = cur.fetchone()[0]
            cur.execute("DELETE FROM performa_produk WHERE id_laporan=%s", (report_id,))

            for i, row in df.iterrows():
                pid = clean_id(row.get("ID Produk"))
                name = clean_text(row.get("Nama"))
                if not pid or not name:
                    continue
                for source in PRODUCT_SOURCES:
                    indices, metric_indices, mapping = metric_by_source[source]
                    values: dict[str, Any] = {}
                    integer_metrics = {
                        "pesanan", "pesanan_sku", "unit_terjual", "est_pembeli", "impresi_produk",
                        "klik_produk", "tambah_keranjang", "impresi_unik", "klik_unik",
                        "pembeli_tambah_keranjang"
                    }
                    for field, col_idx in metric_indices.items():
                        if field in integer_metrics:
                            values[field] = parse_int(row.iloc[col_idx])
                        else:
                            values[field] = parse_decimal(row.iloc[col_idx], percent=field in {
                                "ctr", "persen_tambah_keranjang", "ctor", "ctr_unik", "persen_atc_unik", "ctor_unik"
                            })
                    used_headers = {mapping[f] for f in metric_indices}
                    extras = {}
                    for col_idx in indices:
                        if col_idx >= len(df.columns):
                            continue
                        header = str(df.columns[col_idx]).strip()
                        if clean_duplicate_header(header) in used_headers:
                            continue
                        val = parse_decimal(row.iloc[col_idx], percent="%" in header or "CTR" in header or "CTOR" in header)
                        if val is not None and val != 0:
                            extras[header] = float(val)
                    from psycopg2.extras import Json
                    performances.append((
                        report_id, pid, source,
                        values.get("gmv"), values.get("pesanan"), values.get("pesanan_sku"),
                        values.get("unit_terjual"), values.get("est_pembeli"), values.get("aov"),
                        values.get("pengembalian_dana"), values.get("impresi_produk"), values.get("klik_produk"),
                        values.get("ctr"), values.get("tambah_keranjang"), values.get("persen_tambah_keranjang"),
                        values.get("ctor"), values.get("impresi_unik"), values.get("klik_unik"),
                        values.get("ctr_unik"), values.get("pembeli_tambah_keranjang"),
                        values.get("persen_atc_unik"), values.get("ctor_unik"), Json(extras)
                    ))
            upsert_many(cur, "performa_produk", [
                "id_laporan", "id_produk", "sumber", "gmv", "pesanan", "pesanan_sku", "unit_terjual",
                "est_pembeli", "aov", "pengembalian_dana", "impresi_produk", "klik_produk", "ctr",
                "tambah_keranjang", "persen_tambah_keranjang", "ctor", "impresi_unik", "klik_unik",
                "ctr_unik", "pembeli_tambah_keranjang", "persen_atc_unik", "ctor_unik", "metrik_lain"
            ], performances, ["id_laporan", "id_produk", "sumber"], [
                "gmv", "pesanan", "pesanan_sku", "unit_terjual", "est_pembeli", "aov", "pengembalian_dana",
                "impresi_produk", "klik_produk", "ctr", "tambah_keranjang", "persen_tambah_keranjang", "ctor",
                "impresi_unik", "klik_unik", "ctr_unik", "pembeli_tambah_keranjang", "persen_atc_unik", "ctor_unik", "metrik_lain"
            ])
            add_import_log(cur, "productList", path, valid, 0, rejected, reject_rows,
                           quality={"periode_mulai": str(start_date), "periode_selesai": str(end_date),
                                    "kolom": len(df.columns), "produk": valid, "baris_performa": len(performances)})
    return {"produk": valid, "performa_produk": len(performances), "ditolak": rejected,
            "periode": f"{start_date} s.d. {end_date}"}


def import_orders(conn, path: Path) -> dict:
    # Baris 2 pada ekspor adalah deskripsi kolom, bukan data.
    df = pd.read_excel(path, sheet_name=0, skiprows=[1], dtype=str)
    df.columns = [str(c).strip() for c in df.columns]
    missing = check_header(df, ORDER_REQUIRED)
    if missing:
        raise ValueError("File ini bukan ekspor Semua Pesanan lengkap. Kolom wajib tidak ada: " + ", ".join(missing))

    rejected_rows: list[tuple[str, int, str]] = []
    rejected = 0
    valid_source_rows = 0
    order_info: dict[str, dict] = {}
    item_groups: dict[tuple[str, str], list[pd.Series]] = defaultdict(list)

    for idx, row in df.iterrows():
        oid = clean_id(row.get("Order ID"))
        if not oid:
            # Abaikan baris kosong murni tanpa menghitungnya sebagai record gagal.
            if any(clean_text(v) for v in row.tolist()):
                rejected += 1
                rejected_rows.append(("OrderSKUList", int(idx) + 3, "Order ID kosong"))
            continue
        valid_source_rows += 1
        created = parse_datetime(row.get("Created Time"))
        if not created:
            rejected += 1
            rejected_rows.append(("OrderSKUList", int(idx) + 3, f"Created Time kosong/tidak valid untuk Order ID {oid}"))
            continue
        if oid not in order_info:
            order_info[oid] = {"_row": row, "_created": created}
        else:
            # Ambil nilai pertama yang tersedia; ekspor mengulang atribut pesanan pada tiap baris SKU.
            old = order_info[oid]["_row"]
            for col in ["Order Status", "Order Substatus", "Normal or Pre-order", "Order Amount",
                        "Shipping Fee After Discount", "Payment Method", "Paid Time", "RTS Time",
                        "Shipped Time", "Delivered Time", "Cancelled Time", "Cancel By", "Cancel Reason",
                        "Tracking ID", "Shipping Provider Name", "Province", "Regency and City"]:
                if not clean_text(old.get(col)) and clean_text(row.get(col)):
                    old[col] = row.get(col)
        sku_id = clean_id(row.get("SKU ID"))
        qty = parse_int(row.get("Quantity"), 0) or 0
        if not sku_id:
            rejected += 1
            rejected_rows.append(("OrderSKUList", int(idx) + 3, f"SKU ID kosong untuk Order ID {oid}"))
            continue
        if qty <= 0:
            rejected += 1
            rejected_rows.append(("OrderSKUList", int(idx) + 3, f"Quantity <= 0 untuk Order ID {oid}, SKU {sku_id}"))
            continue
        item_groups[(oid, sku_id)].append(row)

    order_rows = []
    order_ids = set()
    for oid, info in order_info.items():
        r = info["_row"]
        order_ids.add(oid)
        order_rows.append((
            oid,
            clean_text(r.get("Order Status")) or "Tidak Diketahui",
            clean_text(r.get("Order Substatus")),
            clean_text(r.get("Normal or Pre-order")),
            parse_decimal(r.get("Order Amount")),
            parse_decimal(r.get("Shipping Fee After Discount")),
            clean_text(r.get("Payment Method")),
            info["_created"],
            parse_datetime(r.get("Paid Time")),
            parse_datetime(r.get("RTS Time")),
            parse_datetime(r.get("Shipped Time")),
            parse_datetime(r.get("Delivered Time")),
            parse_datetime(r.get("Cancelled Time")),
            clean_text(r.get("Cancel By")),
            clean_text(r.get("Cancel Reason")),
            clean_text(r.get("Tracking ID")),
            clean_text(r.get("Shipping Provider Name")),
            normalize_province(r.get("Province")),
            normalize_city(r.get("Regency and City")),
        ))

    # Referensi katalog produk sudah tersedia sebelum membuat SKU.
    with conn:
        with conn.cursor() as cur:
            names = product_name_lookup(cur)
            cur.execute("SELECT kode FROM kategori_produk")
            categories = {x[0] for x in cur.fetchall()}
            cur.execute("SELECT seller_sku FROM katalog_produk")
            known_catalog_skus = {x[0] for x in cur.fetchall()}

            catalog_rows = {}
            sku_rows = {}
            item_rows = []
            for (oid, sku_id), rows in item_groups.items():
                first = rows[0]
                seller_sku = clean_text(first.get("Seller SKU"))
                product_name = clean_text(first.get("Product Name"))
                category_code = category_for_sku(seller_sku, clean_text(first.get("Product Category")))
                catalog_link = seller_sku if seller_sku and (seller_sku in known_catalog_skus or category_code in categories) else None
                if seller_sku and category_code in categories and seller_sku not in known_catalog_skus:
                    qty_total = sum(parse_int(r.get("Quantity"), 0) or 0 for r in rows)
                    unit_price = parse_decimal(first.get("SKU Unit Original Price")) or Decimal("0")
                    discount = sum((parse_decimal(r.get("SKU Seller Discount")) or Decimal("0")) for r in rows)
                    unit_discount = discount / Decimal(qty_total) if qty_total else Decimal("0")
                    sale_price = max(Decimal("0"), unit_price - unit_discount)
                    catalog_rows[seller_sku] = (seller_sku, category_code, None, sale_price, Decimal("0"), False, True)
                    known_catalog_skus.add(seller_sku)
                    catalog_link = seller_sku
                product_key = re.sub(r"\s+", " ", product_name or "").strip().casefold()
                product_id = names.get(product_key)
                sku_rows[sku_id] = (sku_id, product_id, catalog_link, clean_text(first.get("Variation")))

                qty = sum(parse_int(r.get("Quantity"), 0) or 0 for r in rows)
                returned = sum(parse_int(r.get("Sku Quantity of return"), 0) or 0 for r in rows)
                if returned > qty:
                    rejected += 1
                    rejected_rows.append(("OrderSKUList", 0, f"Jumlah retur ({returned}) melebihi Quantity ({qty}) untuk Order {oid}, SKU {sku_id}"))
                    continue
                group_status, phase = classify_order(first)
                def sum_col(col: str):
                    vals = [parse_decimal(r.get(col)) for r in rows]
                    vals = [v for v in vals if v is not None]
                    return sum(vals, Decimal("0")) if vals else None
                item_rows.append((
                    oid, sku_id, qty, returned,
                    clean_text(first.get("Cancelation/Return Type")),
                    clean_text(first.get("Order Channel")) or clean_text(first.get("Purchase Channel")),
                    parse_decimal(first.get("SKU Unit Original Price")),
                    sum_col("SKU Subtotal Before Discount"),
                    sum_col("SKU Seller Discount"),
                    sum_col("SKU Platform Discount"),
                    sum_col("SKU Subtotal After Discount"),
                    group_status, phase,
                ))

            upsert_many(cur, "katalog_produk",
                        ["seller_sku", "kode_kategori", "motif", "harga_jual", "hpp", "hpp_dummy", "aktif"],
                        list(catalog_rows.values()), ["seller_sku"], None)
            upsert_many(cur, "sku", ["id_sku", "id_produk", "seller_sku", "variasi"],
                        list(sku_rows.values()), ["id_sku"], ["id_produk", "seller_sku", "variasi"])
            upsert_many(cur, "pesanan", [
                "id_pesanan", "status", "substatus", "jenis_pesanan", "nilai_pesanan", "ongkir_setelah_diskon",
                "metode_pembayaran", "waktu_dibuat", "waktu_dibayar", "waktu_siap_kirim", "waktu_dikirim",
                "waktu_diterima", "waktu_dibatalkan", "dibatalkan_oleh", "alasan_batal", "id_pelacakan",
                "jasa_kirim", "provinsi", "kota"
            ], order_rows, ["id_pesanan"], [
                "status", "substatus", "jenis_pesanan", "nilai_pesanan", "ongkir_setelah_diskon", "metode_pembayaran",
                "waktu_dibuat", "waktu_dibayar", "waktu_siap_kirim", "waktu_dikirim", "waktu_diterima",
                "waktu_dibatalkan", "dibatalkan_oleh", "alasan_batal", "id_pelacakan", "jasa_kirim", "provinsi", "kota"
            ])
            upsert_many(cur, "item_pesanan", [
                "id_pesanan", "id_sku", "jumlah", "jumlah_retur", "jenis_batal_retur", "kanal_pesanan",
                "harga_satuan", "subtotal_sebelum_diskon", "diskon_penjual", "diskon_platform",
                "subtotal_setelah_diskon", "kelompok_status", "fase_alur"
            ], item_rows, ["id_pesanan", "id_sku"], [
                "jumlah", "jumlah_retur", "jenis_batal_retur", "kanal_pesanan", "harga_satuan",
                "subtotal_sebelum_diskon", "diskon_penjual", "diskon_platform", "subtotal_setelah_diskon",
                "kelompok_status", "fase_alur"
            ])
            duplicate_count = sum(max(0, len(group) - 1) for group in item_groups.values())
            accepted_source_rows = max(0, valid_source_rows - rejected)
            add_import_log(cur, "orders", path, accepted_source_rows, duplicate_count,
                           rejected, rejected_rows,
                           quality={"baris_sumber_valid": valid_source_rows, "pesanan_unik": len(order_rows),
                                    "item_unik": len(item_rows), "sku_unik": len(sku_rows),
                                    "seller_sku_katalog_baru": len(catalog_rows)})
    return {"baris_sumber": valid_source_rows, "pesanan_unik": len(order_rows),
            "item_pesanan": len(item_rows), "sku_unik": len(sku_rows), "ditolak": rejected}


def import_income(conn, path: Path) -> dict:
    sheets = excel_sheets(path)
    required_sheets = {"Detail pesanan", "Riwayat penarikan", "Laporan"}
    missing_sheets = required_sheets - set(sheets)
    if missing_sheets:
        raise ValueError("Sheet Pendapatan tidak lengkap: " + ", ".join(sorted(missing_sheets)))
    df = pd.read_excel(path, sheet_name="Detail pesanan", dtype=str)
    df.columns = [str(c).strip() for c in df.columns]
    missing = check_header(df, INCOME_REQUIRED)
    if missing:
        raise ValueError("Kolom wajib Detail pesanan hilang: " + ", ".join(missing))
    hist = pd.read_excel(path, sheet_name="Riwayat penarikan", dtype=str)
    hist.columns = [str(c).strip() for c in hist.columns]
    report_raw = pd.read_excel(path, sheet_name="Laporan", header=None, dtype=str)
    period_txt = clean_text(report_raw.iat[1, 5] if report_raw.shape[0] > 1 and report_raw.shape[1] > 5 else None)
    pm = re.search(r"(\d{4}/\d{2}/\d{2})\s*-\s*(\d{4}/\d{2}/\d{2})", period_txt or "")
    if not pm:
        raise ValueError("Periode di sheet Laporan tidak ditemukan; format YYYY/MM/DD-YYYY/MM/DD.")
    period_start, period_end = parse_date(pm.group(1)), parse_date(pm.group(2))

    rejected_rows: list[tuple[str, int, str]] = []
    rejected = 0
    history_rows = []
    reference_by_day: dict[date, list[str]] = defaultdict(list)
    for i, r in hist.iterrows():
        ref_id = clean_id(r.get("ID referensi"))
        requested = parse_datetime(r.get("Waktu permintaan"))
        if not ref_id or not requested:
            rejected += 1
            rejected_rows.append(("Riwayat penarikan", int(i) + 2, "ID referensi atau Waktu permintaan tidak valid"))
            continue
        kind = clean_text(r.get("Jenis transaksi"))
        history_rows.append((ref_id, kind, requested, parse_datetime(r.get("Waktu keberhasilan")),
                             parse_decimal(r.get("Total")) or Decimal("0"), clean_text(r.get("Status")),
                             clean_text(r.get("Rekening bank"))))
        if kind and kind.casefold() == "earnings":
            reference_by_day[requested.date()].append(ref_id)

    with conn:
        with conn.cursor() as cur:
            upsert_many(cur, "riwayat_penarikan", [
                "id_referensi", "jenis_transaksi", "waktu_permintaan", "waktu_keberhasilan", "total", "status", "rekening_bank"
            ], history_rows, ["id_referensi"], [
                "jenis_transaksi", "waktu_permintaan", "waktu_keberhasilan", "total", "status", "rekening_bank"
            ])
            cur.execute("SELECT id_pesanan FROM pesanan")
            order_ids = {x[0] for x in cur.fetchall()}
            income_rows = []
            for i, r in df.iterrows():
                txid = clean_id(r.get("ID Pesanan/Penyesuaian"))
                tx_type = clean_text(r.get("Jenis transaksi"))
                payment_date = parse_date(r.get("Waktu pembayaran pesanan"))
                if not txid or not tx_type or not payment_date:
                    rejected += 1
                    rejected_rows.append(("Detail pesanan", int(i) + 2, "ID transaksi, Jenis transaksi, atau Waktu pembayaran tidak valid"))
                    continue
                related_id = clean_id(r.get("ID pesanan terkait"))
                linked_order = txid if txid in order_ids else (related_id if related_id in order_ids else None)
                refs = reference_by_day.get(payment_date, [])
                linked_ref = refs[0] if len(refs) == 1 else None
                shipping = parse_decimal(r.get("Ongkir"))
                extra = {}
                for header in df.columns:
                    if header in INCOME_FIXED_FEE_HEADERS or header in {
                        "ID Pesanan/Penyesuaian", "Jenis transaksi", "Waktu pemesanan", "Waktu pembayaran pesanan",
                        "Mata uang", "Jumlah penyelesaian pembayaran", "Total Pendapatan", "Subtotal setelah diskon penjual",
                        "Subtotal sebelum diskon", "Diskon penjual", "Biaya produk sesuai jarak dari Program Horison+",
                        "Total pengembalian dana setelah diskon", "Total pengembalian dana sebelum diskon",
                        "Pengembalian dana diskon penjual", "Total Biaya", "Jumlah penyesuaian", "ID pesanan terkait",
                        "Pembayaran oleh pembeli", "Pengembalian dana pembeli", "Diskon voucher yang ditanggung penjual",
                        "Pengembalian dana diskon voucher yang ditanggung penjual", "Diskon platform", "Pengembalian dana diskon platform",
                        "Diskon voucher yang ditanggung platform", "Pengembalian dana diskon voucher yang ditanggung platform",
                        "Diskon ongkir dari penjual", "Perkiraan berat paket", "Berat paket yang bisa dikenai biaya",
                        "Detail produk terjual", "Sumber pesanan"
                    } or header.startswith("Unnamed"):
                        continue
                    amount = parse_decimal(r.get(header))
                    if amount is not None and amount != 0:
                        extra[header] = float(amount)
                from psycopg2.extras import Json
                income_rows.append((
                    txid, tx_type, payment_date, linked_order, linked_ref,
                    parse_date(r.get("Waktu pemesanan")),
                    parse_decimal(r.get("Jumlah penyelesaian pembayaran")) or Decimal("0"),
                    parse_decimal(r.get("Total Pendapatan")),
                    parse_decimal(r.get("Total pengembalian dana setelah diskon")),
                    parse_decimal(r.get("Total Biaya")),
                    parse_decimal(r.get("Biaya komisi platform")),
                    parse_decimal(r.get("Biaya layanan pre-order")),
                    shipping,
                    parse_decimal(r.get("Ongkir yang ditalangi penyedia jasa logistik")),
                    parse_decimal(r.get("Ongkir yang ditanggung platform")),
                    parse_decimal(r.get("Ongkir yang ditanggung pembeli")),
                    parse_decimal(r.get("Pengembalian ongkir yang dibayar pembeli")),
                    parse_decimal(r.get("Ongkir pengembalian barang (yang ditanggung pembeli)")),
                    parse_decimal(r.get("Biaya layanan logistik")),
                    parse_decimal(r.get("Komisi Afiliasi")),
                    parse_decimal(r.get("Komisi Iklan Toko afiliasi")),
                    parse_decimal(r.get("Komisi dinamis")),
                    parse_decimal(r.get("Biaya layanan Program Growth Xtra")),
                    parse_decimal(r.get("Biaya pemrosesan pesanan")),
                    parse_decimal(r.get("PPh Pasal 22 dipungut")),
                    Json(extra)
                ))
            upsert_many(cur, "income_detail", [
                "id_transaksi", "jenis_transaksi", "waktu_pembayaran", "id_pesanan", "id_referensi", "waktu_pemesanan",
                "jumlah_penyelesaian", "total_pendapatan", "total_pengembalian_dana", "total_biaya",
                "biaya_komisi_platform", "biaya_layanan_pre_order", "ongkir", "ongkir_ditalangi_logistik",
                "ongkir_ditanggung_platform", "ongkir_ditanggung_pembeli", "pengembalian_ongkir_pembeli",
                "ongkir_pengembalian_barang", "biaya_layanan_logistik", "komisi_afiliasi", "komisi_iklan_toko_afiliasi",
                "komisi_dinamis", "biaya_growth_xtra", "biaya_pemrosesan_pesanan", "pph_pasal_22", "biaya_lain"
            ], income_rows, ["id_transaksi", "jenis_transaksi", "waktu_pembayaran"], [
                "id_pesanan", "id_referensi", "waktu_pemesanan", "jumlah_penyelesaian", "total_pendapatan",
                "total_pengembalian_dana", "total_biaya", "biaya_komisi_platform", "biaya_layanan_pre_order",
                "ongkir", "ongkir_ditalangi_logistik", "ongkir_ditanggung_platform", "ongkir_ditanggung_pembeli",
                "pengembalian_ongkir_pembeli", "ongkir_pengembalian_barang", "biaya_layanan_logistik", "komisi_afiliasi",
                "komisi_iklan_toko_afiliasi", "komisi_dinamis", "biaya_growth_xtra", "biaya_pemrosesan_pesanan",
                "pph_pasal_22", "biaya_lain"
            ])

            # Baca ringkasan bertingkat: label ada pada kolom B-E, nilai pada kolom F.
            summary_rows = []
            urutan = 0
            for row_idx in range(5, len(report_raw)):
                if report_raw.shape[1] <= 5:
                    break
                label = None
                level = None
                for col_idx in range(1, 5):
                    candidate = clean_text(report_raw.iat[row_idx, col_idx])
                    if candidate:
                        label = candidate
                        level = col_idx - 1
                        break
                value = parse_decimal(report_raw.iat[row_idx, 5])
                if label and value is not None:
                    summary_rows.append((period_start, period_end, urutan, label, level, value))
                    urutan += 1
            cur.execute("DELETE FROM ringkasan_pendapatan WHERE periode_mulai=%s AND periode_selesai=%s", (period_start, period_end))
            if summary_rows:
                from psycopg2.extras import execute_values
                execute_values(cur,
                    "INSERT INTO ringkasan_pendapatan (periode_mulai, periode_selesai, urutan, label, tingkat, nilai) VALUES %s",
                    summary_rows, page_size=BATCH_SIZE)

            accepted = len(history_rows) + len(income_rows) + len(summary_rows)
            add_import_log(cur, "earnings", path, accepted, 0, rejected, rejected_rows,
                           quality={"sheet_detail_rows": len(df), "detail_terima": len(income_rows),
                                    "riwayat_penarikan": len(history_rows), "ringkasan": len(summary_rows),
                                    "periode_mulai": str(period_start), "periode_selesai": str(period_end)})
    return {"income_detail": len(income_rows), "riwayat_penarikan": len(history_rows),
            "ringkasan_pendapatan": len(summary_rows), "ditolak": rejected,
            "periode": f"{period_start} s.d. {period_end}"}


def import_onhold(conn, path: Path) -> dict:
    sheet = excel_sheets(path)[0]
    top = pd.read_excel(path, sheet_name=sheet, header=None, nrows=2, dtype=str)
    download_time = parse_datetime(top.iat[1, 1] if top.shape[0] > 1 and top.shape[1] > 1 else None)
    if not download_time:
        raise ValueError("Metadata 'Waktu pengunduhan' pada baris 2 tidak ditemukan.")
    df = pd.read_excel(path, sheet_name=sheet, header=4, dtype=str)
    df.columns = [str(c).strip() for c in df.columns]
    missing = check_header(df, ONHOLD_REQUIRED)
    if missing:
        raise ValueError("Kolom wajib Onhold hilang: " + ", ".join(missing))

    rejected = 0
    rejected_rows: list[tuple[str, int, str]] = []
    valid_rows = []
    for i, r in df.iterrows():
        tx_id = clean_id(r.get("ID Pesanan/Penyesuaian"))
        if not tx_id:
            if any(clean_text(v) for v in r.tolist()):
                rejected += 1
                rejected_rows.append((sheet, int(i) + 6, "ID Pesanan/Penyesuaian kosong"))
            continue
        related = clean_id(r.get("ID pesanan terkait")) or clean_id(r.get("ID pesanan terkait.1"))
        order_id = related or tx_id
        record = {
            "id_transaksi": tx_id,
            "jenis_transaksi": clean_text(r.get("Jenis transaksi")),
            "id_pesanan": order_id,
            "id_pesanan_terkait": related,
            "id_sku": clean_id(r.get("ID SKU")),
            "nama_produk": clean_text(r.get("Nama produk")),
            "nama_sku": clean_text(r.get("Nama SKU")),
            "waktu_pembuatan_transaksi": parse_date(r.get("Waktu pembuatan transaksi")),
            "estimasi_jumlah_penyelesaian": parse_decimal(r.get("Estimasi jumlah penyelesaian pembayaran")),
            "estimasi_waktu_penyelesaian": clean_text(r.get("Estimasi waktu penyelesaian pembayaran")),
            "alasan_penunggakan": clean_text(r.get("Alasan penunggakan penyelesaian pembayaran")),
            "waktu_pemesanan": parse_date(r.get("Waktu pemesanan")),
            "waktu_pengiriman": parse_date(r.get("Waktu pengiriman pesanan")),
            "tanggal_pengantaran": parse_date(r.get("Tanggal pengantaran pesanan")),
            "jumlah": parse_int(r.get("Jumlah")),
            "total_pendapatan": parse_decimal(r.get("Total Pendapatan")),
        }
        for header, field in ONHOLD_COST_MAP.items():
            record[field] = parse_decimal(r.get(header)) or Decimal("0")
        # id_pesanan wajib di schema, gunakan ID transaksi bila ID pesanan terkait kosong.
        if not record["id_pesanan"]:
            rejected += 1
            rejected_rows.append((sheet, int(i) + 6, "ID pesanan tidak ditemukan"))
            continue
        valid_rows.append(record)

    with conn:
        with conn.cursor() as cur:
            cur.execute("""INSERT INTO snapshot_onhold (waktu_pengunduhan, nama_file)
                VALUES (%s,%s)
                ON CONFLICT (waktu_pengunduhan) DO UPDATE SET nama_file=EXCLUDED.nama_file,
                    diimpor_pada=now()
                RETURNING id""", (download_time, path.name))
            snapshot_id = cur.fetchone()[0]
            cur.execute("DELETE FROM onhold_unsettled WHERE id_snapshot=%s", (snapshot_id,))
            columns = ["id_snapshot"] + list(valid_rows[0].keys()) if valid_rows else ["id_snapshot"]
            insert_rows = [tuple([snapshot_id] + [rec[c] for c in columns[1:]]) for rec in valid_rows]
            if insert_rows:
                from psycopg2.extras import execute_values
                cols_sql = ", ".join('"' + c + '"' for c in columns)
                execute_values(cur, f"INSERT INTO onhold_unsettled ({cols_sql}) VALUES %s", insert_rows, page_size=BATCH_SIZE)

            # Lengkapi hubungan SKU -> produk dengan pencocokan nama persis, bila datanya tersedia.
            cur.execute("SELECT id_produk, nama FROM produk")
            name_to_pid = {re.sub(r"\s+", " ", str(n)).strip().casefold(): pid for pid, n in cur.fetchall() if n}
            for rec in valid_rows:
                if rec["id_sku"] and rec["nama_produk"]:
                    pid = name_to_pid.get(re.sub(r"\s+", " ", rec["nama_produk"]).strip().casefold())
                    if pid:
                        cur.execute("UPDATE sku SET id_produk=%s WHERE id_sku=%s AND id_produk IS NULL", (pid, rec["id_sku"]))

            add_import_log(cur, "unsettled", path, len(valid_rows), 0, rejected, rejected_rows,
                           quality={"snapshot": str(download_time), "jumlah_baris": len(valid_rows), "sheet": sheet})
    return {"snapshot": str(download_time), "onhold_unsettled": len(valid_rows), "ditolak": rejected}


def import_invoices(conn, path: Path) -> dict:
    sheet = excel_sheets(path)[0]
    df = pd.read_excel(path, sheet_name=sheet, dtype=str)
    df.columns = [str(c).strip() for c in df.columns]
    missing = check_header(df, INVOICE_REQUIRED)
    if missing:
        raise ValueError("Kolom wajib invoice hilang: " + ", ".join(missing))
    rows = []
    rejected = 0
    rejected_rows: list[tuple[str, int, str]] = []
    for i, r in df.iterrows():
        invoice = clean_text(r.get("Invoice No."))
        issue_date = parse_date(r.get("Issue date"))
        if not invoice or not issue_date:
            rejected += 1
            rejected_rows.append((sheet, int(i) + 2, "Invoice No. atau Issue date kosong/tidak valid"))
            continue
        rows.append((
            invoice, issue_date,
            parse_decimal(r.get("Invoice amount (w/ tax)")) or Decimal("0"),
            parse_decimal(r.get("Invoice amount (w/o tax)")) or Decimal("0"),
            parse_decimal(r.get("Total tax amount")) or Decimal("0"),
            clean_text(r.get("Account name")),
            clean_text(r.get("Currency")) or "IDR",
            clean_text(r.get("Invoice status")),
            clean_text(r.get("Payment status")),
            parse_decimal(r.get("Unpaid amount")),
            clean_id(r.get("Invoice group ID")),
            clean_id(r.get("Linked transaction report No.")),
        ))
    with conn:
        with conn.cursor() as cur:
            upsert_many(cur, "invoice_iklan", [
                "no_invoice", "tanggal_terbit", "jumlah_dengan_pajak", "jumlah_tanpa_pajak", "total_pajak",
                "nama_akun", "mata_uang", "status_invoice", "status_pembayaran", "sisa_tagihan",
                "id_grup_invoice", "no_laporan_transaksi"
            ], rows, ["no_invoice"], [
                "tanggal_terbit", "jumlah_dengan_pajak", "jumlah_tanpa_pajak", "total_pajak", "nama_akun",
                "mata_uang", "status_invoice", "status_pembayaran", "sisa_tagihan", "id_grup_invoice", "no_laporan_transaksi"
            ])
            add_import_log(cur, "invoice", path, len(rows), 0, rejected, rejected_rows,
                           quality={"sheet": sheet, "jumlah_invoice": len(rows)})
    return {"invoice_iklan": len(rows), "ditolak": rejected}


def validate_inputs(data_dir: Path) -> list[tuple[str, Path, str, dict]]:
    """Validasi struktur file untuk --dry-run tanpa koneksi database."""
    results = []
    for path in find_files(data_dir, "Semua pesanan*.xlsx"):
        try:
            df = pd.read_excel(path, sheet_name=0, skiprows=[1], dtype=str, nrows=5)
            missing = check_header(df, ORDER_REQUIRED)
            if missing:
                results.append(("orders", path, "DITOLAK - kolom wajib hilang: " + ", ".join(missing), {"kolom": len(df.columns)}))
            else:
                full = pd.read_excel(path, sheet_name=0, skiprows=[1], dtype=str)
                results.append(("orders", path, "OK", {"kolom": len(full.columns), "baris": len(full)}))
        except Exception as exc:
            results.append(("orders", path, f"ERROR - {exc}", {}))
    for kind, pattern, sheet, header, required in [
        ("productList", "product_list*.xlsx", "Sheet1", 3, PRODUCT_REQUIRED),
        ("invoice", "Invoice*.xlsx", None, 0, INVOICE_REQUIRED),
    ]:
        for path in find_files(data_dir, pattern):
            try:
                sh = sheet or excel_sheets(path)[0]
                df = pd.read_excel(path, sheet_name=sh, header=header, dtype=str, nrows=5)
                missing = check_header(df, required)
                status = "OK" if not missing else "DITOLAK - kolom wajib hilang: " + ", ".join(missing)
                results.append((kind, path, status, {"kolom": len(df.columns)}))
            except Exception as exc:
                results.append((kind, path, f"ERROR - {exc}", {}))
    for path in find_files(data_dir, "income*.xlsx"):
        try:
            sheets = excel_sheets(path)
            sh = "Detail pesanan"
            df = pd.read_excel(path, sheet_name=sh, dtype=str, nrows=5)
            missing = check_header(df, INCOME_REQUIRED)
            status = "OK" if not missing else "DITOLAK - kolom wajib hilang: " + ", ".join(missing)
            results.append(("earnings", path, status, {"sheet": sh, "baris_preview": len(df), "kolom": len(df.columns), "sheets": sheets}))
        except Exception as exc:
            results.append(("earnings", path, f"ERROR - {exc}", {}))
    for path in find_files(data_dir, "Onhold*.xlsx"):
        try:
            sh = excel_sheets(path)[0]
            df = pd.read_excel(path, sheet_name=sh, header=4, dtype=str, nrows=5)
            missing = check_header(df, ONHOLD_REQUIRED)
            status = "OK" if not missing else "DITOLAK - kolom wajib hilang: " + ", ".join(missing)
            results.append(("unsettled", path, status, {"sheet": sh, "kolom": len(df.columns)}))
        except Exception as exc:
            results.append(("unsettled", path, f"ERROR - {exc}", {}))
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description="Import file Excel Gupala Business Hub ke PostgreSQL.")
    parser.add_argument("--data-dir", default=str(DEFAULT_DATA_DIR), help="Folder yang berisi file Excel mentah (default: data_raw)")
    parser.add_argument("--dry-run", action="store_true", help="Validasi struktur dan jumlah baris tanpa menulis ke database")
    args = parser.parse_args()
    data_dir = Path(args.data_dir).expanduser().resolve()
    load_dotenv(BASE_DIR / ".env")

    if not data_dir.exists():
        print(f"Folder data tidak ditemukan: {data_dir}")
        print("Buat folder data_raw/ dan masukkan file Excel TikTok Shop ke dalamnya, atau gunakan --data-dir.")
        return 2

    if args.dry_run:
        results = validate_inputs(data_dir)
        if not results:
            print(f"Tidak ada file Excel yang cocok di {data_dir}")
            return 1
        print("\nVALIDASI FILE (DRY RUN - TIDAK ADA DATA YANG DITULIS)\n")
        for kind, path, status, info in results:
            print(f"[{kind}] {path.name}: {status}")
            if info:
                print("   ", json.dumps(info, ensure_ascii=False, default=str))
        print("\nCatatan: dry-run memeriksa header dan struktur file; bukan pengganti validasi constraint PostgreSQL.")
        return 0 if all(s == "OK" for _, _, s, _ in results) else 1

    conn = None
    try:
        conn = db_connect()
        with conn.cursor() as cur:
            cur.execute("SELECT current_database(), current_user, version()")
            dbname, username, version = cur.fetchone()
            print(f"Terhubung ke database {dbname} sebagai {username}")
            cur.execute("SELECT to_regclass('public.pesanan'), to_regclass('public.riwayat_impor')")
            check = cur.fetchone()
            if not check[0] or not check[1]:
                raise RuntimeError("Tabel schema.sql belum tersedia. Jalankan schema.sql terlebih dahulu.")
        # Pastikan sumber data sudah tersedia sebelum impor yang bergantung pada FK.
        for kind, pattern, fn in [
            ("productList", "product_list*.xlsx", import_product_list),
            ("orders", "Semua pesanan*.xlsx", import_orders),
            ("earnings", "income*.xlsx", import_income),
            ("unsettled", "Onhold*.xlsx", import_onhold),
            ("invoice", "Invoice*.xlsx", import_invoices),
        ]:
            paths = find_files(data_dir, pattern)
            if not paths:
                print(f"\n[{kind}] Tidak ada file yang cocok ({pattern}); dilewati.")
                continue
            for path in paths:
                print(f"\n[{kind}] Memproses {path.name}")
                try:
                    result = fn(conn, path)
                    print("  BERHASIL:", json.dumps(result, ensure_ascii=False, default=str))
                except Exception as exc:
                    conn.rollback()
                    message = f"{type(exc).__name__}: {exc}"
                    print("  GAGAL:", message)
                    fail_file_log(conn, kind, path, message)
        print("\nSelesai. Periksa tabel riwayat_impor dan baris_ditolak_impor untuk ringkasan impor.")
        return 0
    except Exception as exc:
        print(f"ERROR: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    finally:
        if conn is not None:
            conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
