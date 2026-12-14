from pathlib import Path
import re
import pandas as pd

# Lokasi file data mentah pesanan (sesuaikan jika nama filenya berbeda)
FILE_PATH = Path("data_raw/Semua pesanan2.xlsx")

# Folder output untuk menyimpan hasil data yang sudah dibersihkan
OUTPUT_DIR = Path("data_clean")

# Daftar 32 kolom terpilih dari ekspor pesanan
SELECTED_COLUMNS = [
    "Order ID",
    "Order Status",
    "Order Substatus",
    "Cancelation/Return Type",
    "Normal or Pre-order",
    "SKU ID",
    "Seller SKU",
    "Product Name",
    "Variation",
    "Quantity",
    "Sku Quantity of return",
    "SKU Unit Original Price",
    "SKU Subtotal Before Discount",
    "SKU Platform Discount",
    "SKU Seller Discount",
    "SKU Subtotal After Discount",
    "Tracking ID",
    "Delivery Option",
    "Shipping Provider Name",
    "Province",
    "Regency and City",
    "Payment Method",
    "Weight(kg)",
    "Product Category",
    "Package ID",
    "Purchase Channel",
    "Order Channel",
    "Creator Handle",
    "Created Time",
    "Delivered Time",
    "Order Refund Amount",
    "Order Amount",
]

# Daftar kolom numerik yang perlu dibersihkan format angkanya
NUMERIC_COLUMNS = [
    "Quantity",
    "Sku Quantity of return",
    "SKU Unit Original Price",
    "SKU Subtotal Before Discount",
    "SKU Platform Discount",
    "SKU Seller Discount",
    "SKU Subtotal After Discount",
    "Weight(kg)",
    "Order Refund Amount",
    "Order Amount",
]

# Daftar kolom tanggal/waktu dengan format DD/MM/YYYY HH:MM:SS
DATETIME_COLUMNS = [
    "Created Time",
    "Delivered Time",
]

# Kamus normalisasi provinsi ke bahasa Indonesia baku
MAP_PROVINSI = {
    "west java": "Jawa Barat",
    "central java": "Jawa Tengah",
    "east java": "Jawa Timur",
    "jakarta": "DKI Jakarta",
    "dki jakarta": "DKI Jakarta",
    "yogyakarta": "DI Yogyakarta",
    "special region of yogyakarta": "DI Yogyakarta",
    "di yogyakarta": "DI Yogyakarta",
    "north sumatra": "Sumatera Utara",
    "south sumatra": "Sumatera Selatan",
    "west sumatra": "Sumatera Barat",
    "riau islands": "Kepulauan Riau",
    "bangka belitung islands": "Kepulauan Bangka Belitung",
    "west kalimantan": "Kalimantan Barat",
    "east kalimantan": "Kalimantan Timur",
    "south kalimantan": "Kalimantan Selatan",
    "central kalimantan": "Kalimantan Tengah",
    "north kalimantan": "Kalimantan Utara",
    "south sulawesi": "Sulawesi Selatan",
    "north sulawesi": "Sulawesi Utara",
    "central sulawesi": "Sulawesi Tengah",
    "southeast sulawesi": "Sulawesi Tenggara",
    "west sulawesi": "Sulawesi Barat",
    "north maluku": "Maluku Utara",
    "west nusa tenggara": "Nusa Tenggara Barat",
    "east nusa tenggara": "Nusa Tenggara Timur",
}

# Kamus arah mata angin bahasa Inggris ke bahasa Indonesia
ARAH_INGGRIS_KE_ID = {
    "west": "Barat",
    "east": "Timur",
    "north": "Utara",
    "south": "Selatan",
    "central": "Tengah",
    "southeast": "Tenggara",
}


def bersihkan_teks(nilai) -> str:
  # Ubah nilai ke string, ganti None/NaN dengan kosong, lalu rapikan spasi
  teks = re.sub(r"\s+", " ", str(nilai if nilai is not None else "")).strip()
  # Kembalikan string kosong jika berisi nilai kosong/placeholder
  if teks == "" or teks.lower() in {"nan", "none", "-"}:
    return ""
  return teks


def bersihkan_provinsi(nilai) -> str:
  # Bersihkan spasi dan placeholder kosong terlebih dahulu
  teks = bersihkan_teks(nilai)
  if not teks:
    return ""
  # Cocokkan dengan kamus provinsi; jika tidak ada, gunakan Title Case rapi
  return MAP_PROVINSI.get(teks.lower(), teks.title())


def bersihkan_kab_kota(nilai) -> str:
  # Bersihkan spasi dan placeholder kosong terlebih dahulu
  teks = bersihkan_teks(nilai)
  if not teks:
    return ""
  # Hapus akhiran 'Regency' atau 'City' jika ada
  teks = re.sub(r"\s+(?:regency|city)$", "", teks, flags=re.IGNORECASE).strip()
  # Hapus awalan administratif seperti 'Kab.', 'Kabupaten', 'Kota', 'Kota Administrasi'
  teks = re.sub(
      r"^(?:kabupaten kota|kota administrasi|kab\.?|kabupaten|kota)\s+",
      "",
      teks,
      flags=re.IGNORECASE,
  ).strip()
  # Jika diawali arah bahasa Inggris (misal 'West Tanjung Jabung'), ubah ke '<Wilayah> <Arah>'
  cocok_arah = re.match(
      r"^(west|east|north|south|central|southeast)\s+(.+)$",
      teks,
      flags=re.IGNORECASE,
  )
  if cocok_arah:
    arah_id = ARAH_INGGRIS_KE_ID[cocok_arah.group(1).lower()]
    nama_wilayah = cocok_arah.group(2).strip().title()
    return f"{nama_wilayah} {arah_id}"
  return teks.title()


def bersihkan_angka(series: pd.Series, isi_kosong_nol: bool = True) -> pd.Series:
  # Bersihkan teks, hilangkan pemisah ribuan/simbol mata uang jika ada, lalu ubah ke float
  s_bersih = (
      series.fillna("")
      .astype(str)
      .str.strip()
      .replace({"": None, "-": None, "nan": None, "None": None})
      .str.replace(",", "", regex=False)
      .str.replace("Rp", "", regex=False)
      .str.strip()
  )
  angka = pd.to_numeric(s_bersih, errors="coerce")
  # Isi nilai kosong dengan 0 jika diminta (sangat berguna untuk kuantitas, diskon, dan refund)
  if isi_kosong_nol:
    angka = angka.fillna(0)
  return angka


def klasifikasikan_status_retur(row: pd.Series) -> pd.Series:
  # Ambil nilai status, substatus, dan tipe batal/retur lalu rapikan ke huruf kecil
  status = bersihkan_teks(row.get("Order Status", "")).lower()
  substatus = bersihkan_teks(row.get("Order Substatus", "")).lower()
  tipe_batal_retur = bersihkan_teks(row.get("Cancelation/Return Type", "")).lower()

  # 1. Cek Batal: status/substatus dibatalkan atau Cancelation/Return Type berisi 'cancel'
  if (
      status == "dibatalkan"
      or substatus == "dibatalkan"
      or "cancel" in tipe_batal_retur
  ):
    return pd.Series(["Batal", "Phase 1 - Batal", "Tidak"])

  # 2. Cek Retur / Refund: Cancelation/Return Type berisi 'return' atau 'refund'
  #    (umumnya saat Order Status & Order Substatus 'selesai')
  if "return" in tipe_batal_retur or "refund" in tipe_batal_retur:
    return pd.Series(["Retur / Refund", "Retur", "Ya"])

  # 3. Cek Selesai normal: Order Status 'selesai', Order Substatus 'selesai',
  #    dan Cancelation/Return Type kosong
  if status == "selesai" and substatus in {"selesai", ""} and tipe_batal_retur == "":
    return pd.Series(["Selesai", "Phase 3 - Selesai", "Tidak"])

  # 4. Cek Sedang Berjalan: masih di fase persiapan kirim atau pengiriman
  if status in {"perlu dikirim", "dikirim"} or substatus in {
      "menunggu pengambilan",
      "menunggu pengiriman",
      "sedang transit",
      "terkirim",
  }:
    fase = (
        "Phase 2 - Pengiriman"
        if (status == "dikirim" or substatus in {"sedang transit", "terkirim"})
        else "Phase 1 - Proses Kirim"
    )
    return pd.Series(["Sedang Berjalan", fase, "Tidak"])

  # 5. Cadangan jika ada kombinasi baru yang belum terdaftar
  return pd.Series(["Lainnya", "Perlu Dicek", "Tidak"])


def muat_dan_bersihkan(filepath: Path) -> pd.DataFrame:
  # Pastikan file sumber tersedia
  if not filepath.exists():
    raise FileNotFoundError(f"File tidak ditemukan: {filepath}")

  # Baca file dengan melewati baris deskripsi (index 1) sebagai string
  if filepath.suffix.lower() == ".csv":
    df_raw = pd.read_csv(filepath, skiprows=[1], dtype=str)
  else:
    xls = pd.ExcelFile(filepath)
    df_raw = pd.read_excel(xls, sheet_name=xls.sheet_names[0], skiprows=[1], dtype=str)

  # Rapikan nama kolom mentah lalu ambil kolom yang cocok dengan daftar 32 kolom terpilih
  df_raw.columns = df_raw.columns.astype(str).str.strip()
  kolom_ada = [col for col in SELECTED_COLUMNS if col in df_raw.columns]
  df = df_raw[kolom_ada].copy()

  # Bersihkan spasi berlebih pada seluruh kolom teks/string
  for col in df.columns:
    if col not in NUMERIC_COLUMNS and col not in DATETIME_COLUMNS:
      df[col] = df[col].apply(bersihkan_teks)

  # Normalisasi kolom wilayah agar seragam berbahasa Indonesia tanpa kata bahasa Inggris
  if "Province" in df.columns:
    df["Province"] = df["Province"].apply(bersihkan_provinsi)
  if "Regency and City" in df.columns:
    df["Regency and City"] = df["Regency and City"].apply(bersihkan_kab_kota)

  # Bersihkan kolom numerik
  for col in NUMERIC_COLUMNS:
    if col in df.columns:
      df[col] = bersihkan_angka(df[col], isi_kosong_nol=True)

  # Parsing kolom tanggal/waktu dengan format DD/MM/YYYY HH:MM:SS
  for col in DATETIME_COLUMNS:
    if col in df.columns:
      df[col] = pd.to_datetime(
          df[col].replace("", pd.NA),
          format="%d/%m/%Y %H:%M:%S",
          errors="coerce",
      )

  # Terapkan aturan klasifikasi status & retur
  df[["kelompok_status", "fase_alur", "ada_retur"]] = df.apply(
      klasifikasikan_status_retur, axis=1
  )

  return df


def ekspor_hasil(df: pd.DataFrame, output_dir: Path):
  # Buat folder tujuan jika belum ada
  output_dir.mkdir(parents=True, exist_ok=True)

  # Simpan ke Excel (.xlsx) dan CSV (.csv)
  xlsx_path = output_dir / "pesanan_bersih4.xlsx"
  csv_path = output_dir / "pesanan_bersih4.csv"

  df.to_excel(xlsx_path, index=False)
  df.to_csv(csv_path, index=False, encoding="utf-8-sig")

  print("=== RINGKASAN EKSPOR DATA BERSIH ===")
  print(f"Total baris tersimpan : {len(df)}")
  print(f"Total kolom tersimpan : {len(df.columns)}")
  print(f"File Excel tersimpan  : {xlsx_path}")
  print(f"File CSV tersimpan    : {csv_path}")

  print("\n=== DISTRIBUSI KELOMPOK STATUS ===")
  print(df["kelompok_status"].value_counts(dropna=False).to_string())

  print("\n=== DISTRIBUSI FASE ALUR ===")
  print(df["fase_alur"].value_counts(dropna=False).to_string())


if __name__ == "__main__":
  df_bersih = muat_dan_bersihkan(FILE_PATH)
  ekspor_hasil(df_bersih, OUTPUT_DIR)