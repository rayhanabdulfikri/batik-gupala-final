"""Membangun master produk & katalog SKU Batik Gupala dari file tim Data Science.

Sumber:
1. product_list_cleaned.xlsx (sheet `Cleaned`, header baris ke-4)
   - id produk, nama produk, GMV, pesanan, produk terjual.
   - TIDAK berisi harga, stok, bahan, deskripsi, foto.
2. Semua_Pesanan_Clean_2026-11-20_v2.xlsx (sheet `OrderSKUList`)
   - Seller SKU (kode jenis - motif - ukuran), harga normal, diskon, qty.
   - Dipakai untuk mengurai jenis/motif/ukuran dan menghitung kisaran harga.

Output:
- data/processed/master_produk.csv          (132 produk dari product list + harga/ukuran hasil cocok SKU)
- data/processed/master_sku.csv              (141 SKU dari pesanan: jenis, motif, ukuran, harga, qty)
- data/templates/master_produk_manual.csv    (template 132 produk untuk diisi manual: bahan,
                                              deskripsi, stok, foto_url, HPP [HPP internal saja])
- reports/master_produk_summary.{json,md}    (ringkasan cakupan & catatan kualitas data)

Pemakaian:
    python -m scripts.build_master_products
    python -m scripts.build_master_products --products path\\product_list.xlsx --orders path\\orders.xlsx

Catatan:
- HPP hanya ada di template manual untuk kepentingan internal/dashboard.
  JANGAN masukkan HPP ke korpus RAG pelanggan.
- Data asli berada di data/raw/ (di-.gitignore). Script ini tidak mengubah file sumber.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import config  # noqa: E402

DEFAULT_PRODUCTS = config.RAW_DIR / "product_list_cleaned.xlsx"
DEFAULT_ORDERS = config.RAW_DIR / "Semua_Pesanan_Clean_2026-11-20_v2.xlsx"

OUT_MASTER_PRODUK = config.PROCESSED_DIR / "master_produk.csv"
OUT_MASTER_SKU = config.PROCESSED_DIR / "master_sku.csv"
OUT_MANUAL_TEMPLATE = config.BASE_DIR / "data" / "templates" / "master_produk_manual.csv"
OUT_REPORT_JSON = config.REPORTS_DIR / "master_produk_summary.json"
OUT_REPORT_MD = config.REPORTS_DIR / "master_produk_summary.md"

TYPE_LABELS = {"KMJ": "Kemeja", "HEM": "Hem", "KAIN": "Kain"}
SIZE_ORDER = ["S", "M", "L", "XL", "XXL", "XXXL", "XXXXL", "XXXXXL"]
SIZE_MAP = {
    "S": "S",
    "M": "M",
    "L": "L",
    "XL": "XL",
    "XXL": "XXL",
    "XXXL": "XXXL",
    "XXXXL": "XXXXL",
    "XXXXXL": "XXXXXL",
    "2L": "XXL",
    "3L": "XXXL",
    "4L": "XXXXL",
    "5L": "XXXXXL",
    "KAIN": "Kain",
}
SIZE_PATTERN = r"(?:XXXXXL|XXXXL|XXXL|XXL|XL|[2-5]L|KAIN|L|M|S)"

MOTIF_ALIASES = {
    "Geometri Emerald Blue": "Geometry Blue Emerald",
    "Geometri Navy": "Geometry Navy",
    "Geni Salju Terracotta": "Geni Salju Terracota",
    "Genisalju Terracota": "Geni Salju Terracota",
    "Godonggeni Burgundy": "Godong Geni Burgundy",
    "Godonggeni Denim": "Godong Geni Denim",
    "Kawunggeni Biru": "Kawung Geni Biru",
    "Sawunggalingtaro": "Sawunggaling Taro",
    "Meraktarung Gold": "Merak Tarung Gold",
    "Paranggeni Merah": "Parang Geni Merah",
}

# Alias nama motif yang aman untuk pencocokan harga (kunci & nilai dalam bentuk
# huruf kecil tanpa spasi/tanda baca). Hanya berisi ejaan/varian nama yang jelas
# merujuk motif yang sama; JANGAN menambahkan warna berbeda ke sini.
MATCH_ALIASES = {
    "geometrinavy": "geometrynavy",
    "geometriemeraldblue": "geometryblueemerald",
    "genisaljuterracotta": "genisaljuterracota",
}

COLOR_WORDS = {
    "putih", "hitam", "merah", "biru", "hijau", "kuning", "maroon", "burgundy",
    "gold", "navy", "denim", "lemon", "mahogany", "terracota", "terracotta", "emerald",
    "baby", "blue", "taro", "slime", "abu", "silver", "sage", "mustard",
    "peach", "pink", "coklat", "krem", "beige", "sogan", "ungu", "olive",
    "yellow", "butter", "green", "red", "white", "black", "brown", "cream",
    "grey", "gray", "orange", "purple", "mint", "softblue",
}

MANUAL_COLUMNS = [
    "produk_id", "nama_produk", "jenis", "motif",
    "harga_normal_min", "harga_normal_max",
    "harga_setelah_diskon_min", "harga_setelah_diskon_max",
    "ukuran_tersedia", "sku_terkait",
    "bahan", "deskripsi", "stok", "foto_url", "hpp", "catatan_manual",
]


def _rupiah(value: float | None) -> str:
    if value is None or pd.isna(value):
        return "-"
    return "Rp" + f"{int(round(float(value))):,}".replace(",", ".")


def _to_number(value) -> float | None:
    """Mengubah 'Rp466.671.698' / '1.234' / 1234 menjadi angka."""
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip()
    if not text:
        return None
    text = re.sub(r"(?i)^rp\.?\s*", "", text)
    text = text.replace(" ", "")
    if text.startswith("-"):
        return None
    # Format Indonesia: titik = pemisah ribuan; koma = desimal.
    text = text.replace(".", "").replace(",", ".")
    try:
        return float(text)
    except ValueError:
        return None


def _split_camel(text: str) -> str:
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", text)


def _title_motif(text: str) -> str:
    text = _split_camel(text)
    text = re.sub(r"[^A-Za-z0-9& ]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    title = text.title()
    return MOTIF_ALIASES.get(title, title)


def parse_seller_sku(raw: str) -> dict:
    """Mengurai Seller SKU contoh: 'KMJ-MARTANDA PUTIH - XXL (2L)'.

    Mengembalikan: seller_sku (spasi dirapikan), kode_kategori, jenis, motif, ukuran.
    """
    normalized = re.sub(r"\s+", " ", str(raw)).strip()
    match = re.match(r"^(KMJ|HEM|KAIN)\s*[- ]\s*(.*)$", normalized, flags=re.I)
    if match:
        code = match.group(1).upper()
        rest = match.group(2)
    else:
        code = "KMJ"
        rest = normalized
    rest = rest.strip(" -")

    size = None
    # Contoh: "XXXL (3L)" atau "GEOMETRY NAVY ( XL )"
    paren = re.search(rf"\(\s*({SIZE_PATTERN})\s*\)\s*$", rest, flags=re.I)
    if paren:
        size = SIZE_MAP.get(paren.group(1).upper())
        rest = rest[: paren.start()]
    # Contoh: "- L", " KAIN", "XXXXXL"
    suffix = re.search(rf"(?:^|[-\s]+)({SIZE_PATTERN})\s*$", rest, flags=re.I)
    if suffix:
        size = size or SIZE_MAP.get(suffix.group(1).upper())
        rest = rest[: suffix.start()]

    rest = rest.strip(" -")
    if not size:
        size = "Kain" if code == "KAIN" else "All size"

    return {
        "seller_sku": normalized,
        "kode_kategori": code,
        "jenis": TYPE_LABELS.get(code, code),
        "motif": _title_motif(rest),
        "ukuran": size,
    }


def parse_product_title(title: str) -> tuple[str, str]:
    """Menebak jenis & motif dari judul produk TikTok (best-effort)."""
    raw = re.sub(r"\s+", " ", str(title)).strip()
    lower = raw.lower()

    if "sarung" in lower:
        jenis = "Sarung"
    elif (
        re.match(r"^(gupala\s+)?kain\b", lower)
        or lower.startswith("gupala batik - kain")
        or re.match(r"^(kain|batik tulis kemeja)", lower) is not None
        and ("kain" in lower or "gb0" in lower or "gb1" in lower or "kain kemeja" in lower)
    ):
        jenis = "Kain"
    elif "blouse" in lower or "atasan wanita" in lower:
        jenis = "Blouse"
    elif re.search(r"\bhem\b", lower) and "kemeja" in lower:
        jenis = "Kemeja & Hem"
    elif re.search(r"\bhem\b", lower):
        jenis = "Hem"
    elif "kemeja" in lower:
        jenis = "Kemeja"
    else:
        jenis = "Lainnya"

    motif = ""
    # 1) Pola eksplisit "motif XXX" (banyak pada produk kain).
    explicit = re.search(r"(?i)\bmotif\s+([A-Za-z0-9& ]{2,40}?)(?=\s+(?:warna|baju|kain|kemeja|blouse|grade|ukuran|qty)\b|\s*[-,(]|$)", raw)
    if explicit:
        motif = explicit.group(1).strip()
    # 2) Potongan sebelum tanda hubung pertama (mis. "GEOMETRI NAVY-Baju kemeja ...").
    if not motif:
        first = re.split(r"\s*[-–—]\s*", raw, maxsplit=1)[0].strip()
        if 2 <= len(first) <= 55 and not re.match(
            r"(?i)^(baju|gupala|kain|batik|sarung|blouse|hem)\b", first
        ):
            motif = first
    # 3) Potongan sebelum kata deskriptif.
    if not motif:
        cut = re.split(
            r"(?i)\s+(?=baju|blouse|kemeja|batik|kain\b|atasan|lengan|premium|modern|motif\b)",
            raw,
            maxsplit=1,
        )[0].strip()
        if 2 <= len(cut) <= 55:
            motif = cut

    motif = _title_motif(motif)
    if not motif or motif.lower() in {"baju", "kemeja", "kain", "batik", "gupala"}:
        motif = "Tidak tercatat"
    return jenis, motif


def _read_product_list(path: Path) -> pd.DataFrame:
    if not path.exists():
        raise FileNotFoundError(
            f"File product list tidak ditemukan: {path}. "
            "Letakkan product_list_cleaned.xlsx di data/raw/ atau berikan --products."
        )
    raw = pd.read_excel(path, sheet_name="Cleaned", header=None)
    header_idx = None
    for idx in range(min(10, len(raw))):
        row = [str(value).strip() for value in raw.iloc[idx].tolist()]
        if "Nama" in row and "ID Produk" in row:
            header_idx = idx
            break
    if header_idx is None:
        raise ValueError("Header 'Nama' dan 'ID Produk' tidak ditemukan di sheet Cleaned.")
    df = raw.iloc[header_idx + 1 :].copy()
    df.columns = [str(value).strip() for value in raw.iloc[header_idx].tolist()]
    df = df[df["Nama"].notna() & df["ID Produk"].notna()].reset_index(drop=True)
    return df


def _read_orders(path: Path) -> pd.DataFrame:
    if not path.exists():
        raise FileNotFoundError(
            f"File pesanan tidak ditemukan: {path}. "
            "Letakkan Semua_Pesanan_Clean_2026-11-20_v2.xlsx di data/raw/ atau berikan --orders."
        )
    return pd.read_excel(path, sheet_name="OrderSKUList")


def _build_sku_catalog(orders: pd.DataFrame) -> tuple[pd.DataFrame, list[dict]]:
    df = orders.copy()
    df["_seller_sku"] = df["Seller SKU"].astype(str).map(lambda value: re.sub(r"\s+", " ", value).strip())
    parsed = {sku: parse_seller_sku(sku) for sku in df["_seller_sku"].unique()}

    qty = pd.to_numeric(df["Quantity"], errors="coerce").fillna(0)
    unit_price = pd.to_numeric(df["SKU Unit Original Price"], errors="coerce")
    before = pd.to_numeric(df["SKU Subtotal Before Discount"], errors="coerce")
    seller_discount = pd.to_numeric(df["SKU Seller Discount"], errors="coerce").fillna(0)
    after = pd.to_numeric(df["SKU Subtotal After Discount"], errors="coerce")
    df["_qty"] = qty
    df["_unit_price"] = unit_price
    df["_after_seller_discount_unit"] = (before - seller_discount) / qty.where(qty > 0)
    df["_after_all_discount_unit"] = after / qty.where(qty > 0)
    df["_status"] = df["Order Status"].astype(str).str.strip()

    rows: list[dict] = []
    anomalies: list[dict] = []
    for sku, group in df.groupby("_seller_sku", sort=True):
        info = parsed[sku]
        prices = group["_unit_price"].dropna()
        promo_seller = group["_after_seller_discount_unit"].dropna()
        promo_all = group["_after_all_discount_unit"].dropna()
        selesai = group[group["_status"] == "Selesai"]
        if prices.nunique() > 1:
            anomalies.append(
                {
                    "seller_sku": sku,
                    "jenis_masalah": "Harga normal bervariasi antar pesanan",
                    "nilai_unik": sorted({int(value) for value in prices.unique()}),
                }
            )
        rows.append(
            {
                "seller_sku": sku,
                "kode_kategori": info["kode_kategori"],
                "jenis": info["jenis"],
                "motif": info["motif"],
                "ukuran": info["ukuran"],
                "harga_normal_min": int(prices.min()) if not prices.empty else None,
                "harga_normal_max": int(prices.max()) if not prices.empty else None,
                "harga_normal_median": int(round(prices.median())) if not prices.empty else None,
                "harga_setelah_diskon_penjual_min": int(round(promo_seller.min())) if not promo_seller.empty else None,
                "harga_setelah_diskon_penjual_max": int(round(promo_seller.max())) if not promo_seller.empty else None,
                "harga_setelah_diskon_penjual_median": int(round(promo_seller.median())) if not promo_seller.empty else None,
                "harga_setelah_diskon_min": int(round(promo_all.min())) if not promo_all.empty else None,
                "harga_setelah_diskon_max": int(round(promo_all.max())) if not promo_all.empty else None,
                "harga_setelah_diskon_median": int(round(promo_all.median())) if not promo_all.empty else None,
                "qty_total": int(group["_qty"].sum()),
                "qty_terjual_selesai": int(selesai["_qty"].sum()),
                "jumlah_order": int(group["Order ID"].nunique()),
                "jumlah_baris": int(len(group)),
            }
        )
    sku_df = pd.DataFrame(rows).sort_values(["jenis", "motif", "ukuran", "seller_sku"], key=lambda s: s.str.lower() if s.dtype == object else s)
    return sku_df.reset_index(drop=True), anomalies


def _sku_type_matches(jenis_produk: str, sku: pd.DataFrame) -> pd.DataFrame:
    if jenis_produk == "Kain":
        mask = (sku["kode_kategori"] == "KAIN") | (sku["ukuran"] == "Kain")
    elif jenis_produk == "Kemeja":
        mask = sku["kode_kategori"] == "KMJ"
    elif jenis_produk == "Hem":
        mask = sku["kode_kategori"] == "HEM"
    elif jenis_produk == "Kemeja & Hem":
        mask = sku["kode_kategori"].isin(["KMJ", "HEM"])
    else:
        mask = pd.Series(False, index=sku.index)
    return sku[mask]


MATCHED_NOTES = ("cocok motif", "cocok alias", "cocok motif tanpa warna")


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", str(text).lower())


def _match_skus_for_product(title: str, motif_produk: str, jenis_produk: str, sku: pd.DataFrame) -> tuple[pd.DataFrame, str]:
    """Mencocokkan produk ke SKU pesanan secara konservatif.

    Aturan (berurutan):
    1. Motif SKU utuh (tanpa spasi) muncul di judul -> cocok motif.
    2. Alias ejaan motif (mis. GEOMETRI NAVY) muncul di judul -> cocok alias.
    3. Semua kata motif SKU ada di judul -> cocok motif.
    4. SKU punya kata warna yang tidak muncul di judul, judul tidak menyebut warna
       lain, dan semua kata non-warna SKU ada di judul -> hanya diterima jika
       kandidatnya tunggal (tidak ambigu).

    Jika warna di judul bertentangan dengan warna SKU, atau ada lebih dari satu
    kandidat SKU, produk dianggap tidak cocok/tidak diberi harga agar tidak salah.
    """
    candidates = _sku_type_matches(jenis_produk, sku)
    if candidates.empty:
        return candidates, "tidak cocok"

    title_tokens = set(_tokenize(title))
    title_compact = "".join(_tokenize(title))
    title_colors = {token for token in title_tokens if token in COLOR_WORDS}

    exact: list[str] = []
    alias: list[str] = []
    full_token: list[str] = []
    no_color_token: list[str] = []
    alias_sources_by_target: dict[str, list[str]] = {}
    for source, target in MATCH_ALIASES.items():
        alias_sources_by_target.setdefault(target, []).append(source)

    # Cek per motif (bukan per baris SKU) agar ukuran S/M/L dari motif yang sama
    # tidak dianggap kandidat berbeda/ambigu.
    motif_tokens: dict[str, list[str]] = {}
    motif_rows: dict[str, list[int]] = {}
    for idx, row in candidates.iterrows():
        motif_key = str(row["motif"])
        if motif_key not in motif_tokens:
            token_list = _tokenize(motif_key)
            if not token_list:
                continue
            motif_tokens[motif_key] = token_list
            motif_rows[motif_key] = []
        motif_rows[motif_key].append(idx)

    for motif_key, tokens in motif_tokens.items():
        compact = "".join(tokens)
        if len(compact) >= 5 and compact in title_compact:
            exact.append(motif_key)
            continue
        if any(source in title_compact for source in alias_sources_by_target.get(compact, [])):
            alias.append(motif_key)
            continue
        if all(token in title_tokens for token in tokens):
            full_token.append(motif_key)
            continue
        colors = {token for token in tokens if token in COLOR_WORDS}
        noncolor = [token for token in tokens if token not in COLOR_WORDS]
        if colors and noncolor and not title_colors and all(token in title_tokens for token in noncolor):
            # Hanya aman jika tidak ada motif SKU lain dengan kata non-warna yang sama
            # (mis. "Merak Tarung" -> "Merak Tarung Gold" boleh; "Sawunggaling Gurdo"
            # tidak boleh asal cocok ke "Sawunggaling Taro").
            shared_base = any(
                other != motif_key
                and set(noncolor) & {t for t in other_tokens if t not in COLOR_WORDS}
                for other, other_tokens in motif_tokens.items()
            )
            if not shared_base:
                no_color_token.append(motif_key)

    def _select(motifs: list[str]) -> list[int]:
        return [idx for motif_key in motifs for idx in motif_rows[motif_key]]

    if exact:
        return candidates.loc[_select(exact)], "cocok motif"
    if alias:
        return candidates.loc[_select(alias)], "cocok alias"
    if full_token:
        return candidates.loc[_select(full_token)], "cocok motif"
    if len(no_color_token) == 1:
        return candidates.loc[_select(no_color_token)], "cocok motif tanpa warna"
    if len(no_color_token) > 1:
        return candidates.iloc[0:0], "ambigu (beberapa SKU)"
    return candidates.iloc[0:0], "tidak cocok"


def _format_sizes(sizes) -> str:
    unique = {str(size) for size in sizes if size and str(size) not in {"nan", "None"}}
    ordered = [size for size in SIZE_ORDER if size in unique]
    extras = sorted(unique - set(SIZE_ORDER))
    return ", ".join(ordered + extras)


def _build_product_master(products: pd.DataFrame, sku: pd.DataFrame) -> tuple[pd.DataFrame, list[dict]]:
    products = products.copy()
    products["_nama"] = products["Nama"].astype(str).str.replace(r"\s+", " ", regex=True).str.strip()
    products["_id"] = products["ID Produk"].astype(str).str.strip()
    products = products[products["_id"] != ""].drop_duplicates(subset=["_id"]).reset_index(drop=True)

    rows: list[dict] = []
    unmatched: list[dict] = []
    for _, product in products.iterrows():
        title = product["_nama"]
        jenis, motif = parse_product_title(title)
        matched, match_note = _match_skus_for_product(title, motif, jenis, sku)

        harga_normal_min = harga_normal_max = None
        promo_min = promo_max = None
        sizes = ""
        sku_list = ""
        matched_motifs: list[str] = []
        if not matched.empty:
            harga_normal_min = int(matched["harga_normal_min"].min())
            harga_normal_max = int(matched["harga_normal_max"].max())
            promo_min = int(matched["harga_setelah_diskon_min"].min())
            promo_max = int(matched["harga_setelah_diskon_max"].max())
            sizes = _format_sizes(matched["ukuran"].tolist())
            sku_list = "; ".join(matched["seller_sku"].tolist())
            matched_motifs = sorted(set(matched["motif"].astype(str)))
        else:
            unmatched.append(
                {
                    "produk_id": product["_id"],
                    "nama_produk": title,
                    "jenis": jenis,
                    "motif": motif,
                    "alasan": match_note,
                }
            )
        if len(matched_motifs) == 1:
            motif = matched_motifs[0]
        elif len(matched_motifs) > 1:
            motif = " / ".join(matched_motifs)

        rows.append(
            {
                "produk_id": product["_id"],
                "nama_produk": title,
                "rentang_gmv": product.get("Rentang GMV"),
                "gmv": _to_number(product.get("GMV")),
                "pesanan": _to_number(product.get("Pesanan")),
                "produk_terjual": _to_number(product.get("Produk terjual")),
                "jenis": jenis,
                "motif": motif,
                "ukuran_tersedia": sizes,
                "harga_normal_min": harga_normal_min,
                "harga_normal_max": harga_normal_max,
                "harga_setelah_diskon_min": promo_min,
                "harga_setelah_diskon_max": promo_max,
                "sku_terkait": sku_list,
                "jumlah_sku_terkait": int(len(matched)),
                "kecocokan_harga": match_note,
                "bahan": "",
                "deskripsi": "",
                "stok": "",
                "foto_url": "",
            }
        )
    df = pd.DataFrame(rows)
    return df, unmatched


def _write_report(
    products: pd.DataFrame,
    sku: pd.DataFrame,
    unmatched: list[dict],
    sku_anomalies: list[dict],
    products_path: Path,
    orders_path: Path,
) -> dict:
    matched = products[products["kecocokan_harga"].isin(MATCHED_NOTES)]
    ambiguous = products[products["kecocokan_harga"] == "ambigu (beberapa SKU)"]
    summary = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sources": {
            "productList": str(products_path),
            "orders": str(orders_path),
        },
        "counts": {
            "products": int(len(products)),
            "skus": int(len(sku)),
            "productMatchedPrice": int(len(matched)),
            "productAmbiguousPrice": int(len(ambiguous)),
            "productUnmatchedPrice": int(len(products) - len(matched)),
        },
        "jenisProduk": products["jenis"].value_counts().to_dict(),
        "jenisSku": sku["jenis"].value_counts().to_dict(),
        "motifUnikSku": int(sku["motif"].nunique()),
        "ukuranSku": sku["ukuran"].value_counts().to_dict(),
        "matchQuality": products["kecocokan_harga"].value_counts().to_dict(),
        "hargaNormalRange": {
            "min": int(sku["harga_normal_min"].min()),
            "max": int(sku["harga_normal_max"].max()),
        },
        "hargaSetelahDiskonRange": {
            "min": int(sku["harga_setelah_diskon_min"].min()),
            "max": int(sku["harga_setelah_diskon_max"].max()),
        },
        "manualColumns": {
            column: int((products[column].astype(str).str.strip() != "").sum())
            for column in ["bahan", "deskripsi", "stok", "foto_url"]
        },
        "unmatchedProducts": unmatched,
        "skuPriceAnomalies": sku_anomalies[:30],
        "skuPriceAnomalyCount": len(sku_anomalies),
        "notes": [
            "Harga dihitung dari pesanan (1 Okt - 20 Nov 2026), bukan dari product list.",
            "Pencocokan harga bersifat konservatif: hanya motif lengkap/alias/tanpa warna yang jelas.",
            "Produk tanpa pasangan SKU yang cocok/ambigu tetap disertakan dengan harga kosong.",
            "Penyebab umum tidak cocok: produk kain di product list tidak memiliki SKU kain di pesanan, "
            "jenis Blouse/Sarung tidak ada di SKU pesanan, atau warna/motif berbeda.",
            "HPP, bahan, deskripsi, stok, dan foto belum ada di file DS; isi lewat template manual.",
            "HPP bersifat internal; jangan dimasukkan ke korpus RAG pelanggan.",
        ],
    }

    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    OUT_REPORT_JSON.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")

    lines = [
        "# Ringkasan Master Produk & Katalog SKU",
        "",
        f"- Dibuat: {summary['generatedAt']}",
        f"- Product list: `{products_path.name}` → **{len(products)} produk**",
        f"- Pesanan: `{orders_path.name}` → **{len(sku)} SKU unik**",
        f"- Produk dengan harga hasil cocok SKU: **{len(matched)}/{len(products)}**",
        f"- Produk ambigu (tidak diberi harga): **{len(ambiguous)}**",
        f"- Produk tanpa harga cocok: **{len(products) - len(matched)}**",
        "",
        "## Komposisi",
        "",
        "| Jenis (product list) | Jumlah |",
        "|---|---|",
        *[f"| {key} | {value} |" for key, value in summary["jenisProduk"].items()],
        "",
        "| Jenis (SKU pesanan) | Jumlah |",
        "|---|---|",
        *[f"| {key} | {value} |" for key, value in summary["jenisSku"].items()],
        "",
        f"- Motif unik dari SKU: **{summary['motifUnikSku']}**",
        f"- Kisaran harga normal: **{_rupiah(summary['hargaNormalRange']['min'])} – {_rupiah(summary['hargaNormalRange']['max'])}**",
        f"- Kisaran harga setelah diskon: **{_rupiah(summary['hargaSetelahDiskonRange']['min'])} – {_rupiah(summary['hargaSetelahDiskonRange']['max'])}**",
        "",
        "## Kualitas Pencocokan Harga",
        "",
        "| Status cocok | Jumlah produk |",
        "|---|---|",
        *[f"| {key} | {value} |" for key, value in summary["matchQuality"].items()],
        "",
        "## Kolom Manual (masih kosong)",
        "",
        "| Kolom | Terisi |",
        "|---|---|",
        f"| bahan | 0 / {len(products)} |",
        f"| deskripsi | 0 / {len(products)} |",
        f"| stok | 0 / {len(products)} |",
        f"| foto_url | 0 / {len(products)} |",
        f"| hpp (khusus internal) | 0 / {len(products)} |",
        "",
        "## Catatan",
        "",
        *[f"- {note}" for note in summary["notes"]],
    ]
    if sku_anomalies:
        lines += [
            "",
            f"## Anomali Harga SKU ({len(sku_anomalies)} SKU)",
            "",
            "Harga normal berbeda antar pesanan untuk SKU yang sama (kemungkinan perubahan harga/promo):",
            "",
            "| Seller SKU | Nilai unik harga normal |",
            "|---|---|",
            *[
                f"| {item['seller_sku']} | {', '.join(_rupiah(v) for v in item['nilai_unik'])} |"
                for item in sku_anomalies[:20]
            ],
        ]
    if unmatched:
        lines += [
            "",
            "## Produk Tanpa Harga Cocok",
            "",
            "| Produk ID | Nama produk | Jenis | Motif | Alasan |",
            "|---|---|---|---|---|",
            *[
                f"| {item['produk_id']} | {item['nama_produk'][:70]} | {item['jenis']} | {item['motif']} | {item.get('alasan', '-')} |"
                for item in unmatched[:30]
            ],
        ]
        if len(unmatched) > 30:
            lines.append(f"\n… dan {len(unmatched) - 30} produk lainnya (lihat JSON).")
    lines.append("")
    OUT_REPORT_MD.write_text("\n".join(lines), encoding="utf-8")
    return summary


def build(products_path: Path = DEFAULT_PRODUCTS, orders_path: Path = DEFAULT_ORDERS) -> dict:
    products_raw = _read_product_list(products_path)
    orders_raw = _read_orders(orders_path)

    sku_df, sku_anomalies = _build_sku_catalog(orders_raw)
    products_df, unmatched = _build_product_master(products_raw, sku_df)

    config.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    OUT_MANUAL_TEMPLATE.parent.mkdir(parents=True, exist_ok=True)

    products_df.to_csv(OUT_MASTER_PRODUK, index=False, encoding="utf-8")
    sku_df.to_csv(OUT_MASTER_SKU, index=False, encoding="utf-8")

    manual = products_df[
        [
            "produk_id", "nama_produk", "jenis", "motif",
            "harga_normal_min", "harga_normal_max",
            "harga_setelah_diskon_min", "harga_setelah_diskon_max",
            "ukuran_tersedia", "sku_terkait",
        ]
    ].copy()
    for column in ["bahan", "deskripsi", "stok", "foto_url", "hpp", "catatan_manual"]:
        manual[column] = ""
    manual = manual[MANUAL_COLUMNS]
    manual.to_csv(OUT_MANUAL_TEMPLATE, index=False, encoding="utf-8")

    summary = _write_report(
        products_df, sku_df, unmatched, sku_anomalies, products_path, orders_path
    )
    print(f"Master produk  : {OUT_MASTER_PRODUK} ({len(products_df)} baris)")
    print(f"Master SKU     : {OUT_MASTER_SKU} ({len(sku_df)} baris)")
    print(f"Template manual: {OUT_MANUAL_TEMPLATE} ({len(manual)} baris)")
    print(f"Laporan        : {OUT_REPORT_MD}")
    print(
        "Cocok harga    : "
        f"{summary['counts']['productMatchedPrice']}/{summary['counts']['products']} produk"
        f" ({summary['counts']['productAmbiguousPrice']} ambigu)"
    )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Bangun master produk & katalog SKU Batik Gupala.")
    parser.add_argument("--products", type=Path, default=DEFAULT_PRODUCTS, help="Path product_list_cleaned.xlsx")
    parser.add_argument("--orders", type=Path, default=DEFAULT_ORDERS, help="Path Semua_Pesanan_Clean*.xlsx")
    args = parser.parse_args()
    build(args.products, args.orders)


if __name__ == "__main__":
    main()
