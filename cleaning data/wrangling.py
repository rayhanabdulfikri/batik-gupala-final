from pathlib import Path
import re
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent
RAW_DIR = BASE_DIR / "data_raw"
CLEAN_DIR = BASE_DIR / "data_clean"
CLEAN_DIR.mkdir(parents=True, exist_ok=True)


def bersihkan_angka(series: pd.Series) -> pd.Series:
    s = (
        series.astype(str)
        .str.strip()
        .replace({"": "0", "-": "0", "nan": "0", "NaN": "0", "None": "0"})
    )
    s = s.str.replace(r"[Rr][Pp]\s*", "", regex=True).str.replace(",", "", regex=False)
    return pd.to_numeric(s, errors="coerce").fillna(0.0)


def bersihkan_id(series: pd.Series) -> pd.Series:
    return (
        series.astype(str)
        .str.strip()
        .str.replace(r"\.0$", "", regex=True)
    )


def cari_kolom(df: pd.DataFrame, kandidat: list[str]) -> str | None:
    kolom_map = {str(c).strip().lower(): c for c in df.columns}
    for k in kandidat:
        kl = k.strip().lower()
        if kl in kolom_map:
            return kolom_map[kl]
    for k in kandidat:
        kl = k.strip().lower()
        for c_low, c_asli in kolom_map.items():
            if kl in c_low:
                return c_asli
    return None


def muat_lookup_pesanan(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame(columns=["order_id_clean", "produk_pesanan", "qty_pesanan", "provinsi"])

    df = pd.read_excel(path, dtype=str)
    df.columns = [str(c).strip() for c in df.columns]

    if not df.empty:
        first_row_str = " ".join(df.iloc[0].dropna().astype(str).tolist()).lower()
        if (
            "unique order id" in first_row_str
            or "current order status" in first_row_str
            or "platform product name" in first_row_str
        ):
            df = df.iloc[1:].reset_index(drop=True)

    col_id = cari_kolom(df, ["Order ID", "ID Pesanan/Penyesuaian"])
    col_prod = cari_kolom(df, ["Product Name", "Nama produk", "Seller SKU"])
    col_qty = cari_kolom(df, ["Quantity", "Sku Quantity", "Jumlah"])
    col_prov = cari_kolom(df, ["Province", "Provinsi"])

    if not col_id:
        return pd.DataFrame(columns=["order_id_clean", "produk_pesanan", "qty_pesanan", "provinsi"])

    out = pd.DataFrame()
    out["order_id_clean"] = bersihkan_id(df[col_id])
    out["produk_pesanan"] = (
        df[col_prod].replace({"": pd.NA, "nan": pd.NA, "NaN": pd.NA}).fillna("").astype(str).str.strip()
        if col_prod
        else ""
    )
    out["qty_pesanan"] = bersihkan_angka(df[col_qty]) if col_qty else 0.0
    out["provinsi"] = (
        df[col_prov]
        .replace({"": pd.NA, "nan": pd.NA, "NaN": pd.NA})
        .fillna("Tidak Tercatat")
        .astype(str)
        .str.strip()
        if col_prov
        else "Tidak Tercatat"
    )
    out = out[out["order_id_clean"] != ""].copy()

    agg_prod = (
        out[out["produk_pesanan"] != ""]
        .groupby("order_id_clean")["produk_pesanan"]
        .apply(lambda s: ", ".join(dict.fromkeys(s)))
    )
    agg_qty = out.groupby("order_id_clean")["qty_pesanan"].sum()
    agg_prov = out[out["provinsi"] != "Tidak Tercatat"].groupby("order_id_clean")["provinsi"].first()

    ringkas = pd.DataFrame({"order_id_clean": out["order_id_clean"].unique()})
    ringkas["produk_pesanan"] = ringkas["order_id_clean"].map(agg_prod).fillna("")
    ringkas["qty_pesanan"] = ringkas["order_id_clean"].map(agg_qty).fillna(0.0)
    ringkas["provinsi"] = ringkas["order_id_clean"].map(agg_prov).fillna("Tidak Tercatat")
    return ringkas


def parse_detail_produk(teks: str) -> tuple[str, float]:
    if not teks or str(teks).strip().lower() in ("", "nan", "none"):
        return ("", 0.0)
    parts = [p.strip() for p in str(teks).split(";") if p.strip()]
    total_qty = 0.0
    items = []
    for p in parts:
        m = re.match(r"^\s*(.+?)\s*\*\s*([0-9]+(?:\.[0-9]+)?)\s*$", p)
        if m:
            prod_id = m.group(1).strip()
            qty = float(m.group(2))
            total_qty += qty
            items.append(f"Produk {prod_id}")
        else:
            items.append(p)
    label = ", ".join(dict.fromkeys(items)) if items else ""
    return (label, total_qty)


def muat_income(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame()
    df = pd.read_excel(path, dtype=str)
    df.columns = [str(c).strip() for c in df.columns]

    col_id = cari_kolom(df, ["ID Pesanan/Penyesuaian", "Order ID"])
    col_tgl = cari_kolom(df, ["Waktu pemesanan", "Waktu pembayaran pesanan"])
    col_rev = cari_kolom(df, ["Total Pendapatan", "Jumlah penyelesaian pembayaran"])
    col_sub = cari_kolom(df, ["Subtotal sebelum diskon", "Subtotal setelah diskon penjual"])
    col_disc = cari_kolom(df, ["Diskon penjual"])
    col_fee = cari_kolom(df, ["Total Biaya"])
    col_detail = cari_kolom(df, ["Detail produk terjual"])
    col_sumber = cari_kolom(df, ["Sumber pesanan"])

    out = pd.DataFrame()
    out["order_id_clean"] = bersihkan_id(df[col_id]) if col_id else ""
    out["tanggal_order"] = pd.to_datetime(df[col_tgl], errors="coerce") if col_tgl else pd.NaT
    out["nilai_order"] = bersihkan_angka(df[col_sub]) if col_sub else 0.0
    out["total_pendapatan"] = bersihkan_angka(df[col_rev]) if col_rev else 0.0
    out["subtotal_sebelum_diskon"] = bersihkan_angka(df[col_sub]) if col_sub else 0.0
    out["diskon_penjual"] = bersihkan_angka(df[col_disc]) if col_disc else 0.0
    out["total_biaya"] = bersihkan_angka(df[col_fee]) if col_fee else 0.0
    out["sumber_pesanan"] = (
        df[col_sumber].fillna("Tidak Tercatat").astype(str).str.strip() if col_sumber else "Tidak Tercatat"
    )
    out["status_dana"] = "Settled / Terdata"

    if col_detail:
        parsed = df[col_detail].apply(parse_detail_produk)
        out["nama_produk"] = [x[0] for x in parsed]
        out["qty"] = [x[1] for x in parsed]
    else:
        out["nama_produk"] = ""
        out["qty"] = 0.0

    out["sumber_file"] = "income.xlsx"
    return out[out["order_id_clean"] != ""].copy()


def muat_unsettled(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame()
    df = pd.read_excel(path, skiprows=4, dtype=str)
    df.columns = [str(c).strip() for c in df.columns]

    col_id = cari_kolom(df, ["ID Pesanan/Penyesuaian", "ID pesanan terkait"])
    col_tgl = cari_kolom(df, ["Waktu pemesanan", "Waktu pembuatan transaksi"])
    col_rev = cari_kolom(df, ["Total Pendapatan", "Estimasi jumlah penyelesaian pembayaran"])
    col_sub = cari_kolom(df, ["Subtotal sebelum diskon", "Subtotal setelah diskon penjual"])
    col_disc = cari_kolom(df, ["Diskon penjual"])
    col_fee = cari_kolom(df, ["Total Biaya"])
    col_prod = cari_kolom(df, ["Nama produk", "Nama SKU"])
    col_qty = cari_kolom(df, ["Jumlah"])
    col_sumber = cari_kolom(df, ["Sumber pesanan"])

    out = pd.DataFrame()
    out["order_id_clean"] = bersihkan_id(df[col_id]) if col_id else ""
    out["tanggal_order"] = pd.to_datetime(df[col_tgl], errors="coerce") if col_tgl else pd.NaT
    out["nilai_order"] = bersihkan_angka(df[col_sub]) if col_sub else 0.0
    out["total_pendapatan"] = bersihkan_angka(df[col_rev]) if col_rev else 0.0
    out["subtotal_sebelum_diskon"] = bersihkan_angka(df[col_sub]) if col_sub else 0.0
    out["diskon_penjual"] = bersihkan_angka(df[col_disc]) if col_disc else 0.0
    out["total_biaya"] = bersihkan_angka(df[col_fee]) if col_fee else 0.0
    out["nama_produk"] = (
        df[col_prod].replace({"": pd.NA, "nan": pd.NA, "NaN": pd.NA}).fillna("").astype(str).str.strip()
        if col_prod
        else ""
    )
    out["qty"] = bersihkan_angka(df[col_qty]) if col_qty else 0.0
    out["sumber_pesanan"] = (
        df[col_sumber].replace({"": pd.NA, "nan": pd.NA, "NaN": pd.NA}).fillna("Tidak Tercatat").astype(str).str.strip()
        if col_sumber
        else "Tidak Tercatat"
    )
    out["status_dana"] = "On-Hold / Unsettled"
    out["sumber_file"] = "Onhold-unsettled-orders.xlsx"
    return out[out["order_id_clean"] != ""].copy()


def proses_semua_data() -> pd.DataFrame:
    df_inc = muat_income(RAW_DIR / "income.xlsx")
    df_uns = muat_unsettled(RAW_DIR / "Onhold-unsettled-orders.xlsx")
    df_lookup = muat_lookup_pesanan(RAW_DIR / "Semua pesanan.xlsx")

    df_gabungan = pd.concat([df_inc, df_uns], ignore_index=True)

    if not df_lookup.empty:
        df_gabungan = df_gabungan.merge(df_lookup, on="order_id_clean", how="left")
        df_gabungan["produk_pesanan"] = df_gabungan["produk_pesanan"].fillna("")
        df_gabungan["qty_pesanan"] = pd.to_numeric(df_gabungan["qty_pesanan"], errors="coerce").fillna(0.0)
        df_gabungan["provinsi"] = (
            df_gabungan["provinsi"].fillna("Tidak Tercatat").replace({"": "Tidak Tercatat"})
        )

        has_real_prod = df_gabungan["produk_pesanan"].str.strip() != ""
        df_gabungan.loc[has_real_prod, "nama_produk"] = df_gabungan.loc[has_real_prod, "produk_pesanan"]

        has_real_qty = df_gabungan["qty_pesanan"] > 0
        df_gabungan.loc[has_real_qty, "qty"] = df_gabungan.loc[has_real_qty, "qty_pesanan"]
    else:
        df_gabungan["provinsi"] = "Tidak Tercatat"

    df_gabungan["nama_produk"] = (
        df_gabungan["nama_produk"]
        .replace({"": "Produk Tidak Tercatat", "/": "Produk Tidak Tercatat"})
        .fillna("Produk Tidak Tercatat")
    )

    mask_zero = df_gabungan["nilai_order"] == 0
    df_gabungan.loc[mask_zero, "nilai_order"] = df_gabungan.loc[mask_zero, "total_pendapatan"]

    mask_qty = df_gabungan["qty"] <= 0
    df_gabungan.loc[mask_qty, "qty"] = 1.0

    df_gabungan.to_csv(CLEAN_DIR / "transaksi_gabungan_clean.csv", index=False)

    kamus = pd.DataFrame(
        [
            {
                "kolom": col,
                "tipe_data": str(df_gabungan[col].dtype),
                "jumlah_kosong": int(df_gabungan[col].isna().sum()),
            }
            for col in df_gabungan.columns
        ]
    )
    kamus.to_csv(CLEAN_DIR / "kamus_data.csv", index=False)

    print("Selesai! Jumlah baris data gabungan:", len(df_gabungan))
    print("Provinsi terdeteksi:", df_gabungan["provinsi"].nunique(), "nilai unik")
    print("File tersimpan di folder data_clean/")
    return df_gabungan


if __name__ == "__main__":
    proses_semua_data()