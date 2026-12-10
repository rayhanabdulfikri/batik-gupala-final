from pathlib import Path
import re
import pandas as pd

# Lokasi file data mentah (sesuaikan jika nama filenya di folder data_raw berbeda)
FILE_PATH = Path("data_raw/Semua pesanan2.xlsx")

# Kamus khusus provinsi agar penamaannya seragam bahasa Indonesia baku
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

# Pemetaan arah mata angin bahasa Inggris ke padanan bahasa Indonesia
ARAH_INGGRIS_KE_ID = {
    "west": "Barat",
    "east": "Timur",
    "north": "Utara",
    "south": "Selatan",
    "central": "Tengah",
    "southeast": "Tenggara",
}


def bersihkan_provinsi(nilai: str) -> str:
  # Rapikan spasi ganda dan hapus spasi di awal/akhir teks
  teks = re.sub(r"\s+", " ", str(nilai if nilai is not None else "")).strip()
  # Kembalikan string kosong jika nilai kosong atau placeholder 'nan'/'None'/'-'
  if teks == "" or teks.lower() in {"nan", "none", "-"}:
    return ""
  # Cek kamus provinsi berdasarkan huruf kecil
  kunci = teks.lower()
  # Jika ketemu di kamus, pakai hasil standarnya; jika tidak, rapikan kapitalisasinya
  return MAP_PROVINSI.get(kunci, teks.title())


def bersihkan_kab_kota(nilai: str) -> str:
  # Rapikan spasi ganda dan hapus spasi tepi
  teks = re.sub(r"\s+", " ", str(nilai if nilai is not None else "")).strip()
  # Tangani nilai kosong atau tidak valid
  if teks == "" or teks.lower() in {"nan", "none", "-"}:
    return ""

  # Hapus akhiran 'Regency' atau 'City' (contoh: 'Rokan Hulu Regency' -> 'Rokan Hulu')
  teks = re.sub(r"\s+(regency|city)$", "", teks, flags=re.IGNORECASE).strip()

  # Hapus awalan 'Kab.', 'Kabupaten', 'Kota Administrasi', 'Kabupaten Kota', 'Kota' jika ada
  teks = re.sub(
      r"^(kabupaten kota|kota administrasi|kab\.?|kabupaten|kota)\s+",
      "",
      teks,
      flags=re.IGNORECASE,
  ).strip()

  # Cek jika diawali kata arah bahasa Inggris (contoh: 'West Tanjung Jabung', 'West Lampung')
  cocok_arah = re.match(
      r"^(west|east|north|south|central|southeast)\s+(.+)$",
      teks,
      flags=re.IGNORECASE,
  )
  if cocok_arah:
    # Ambil kata arah dalam huruf kecil lalu ubah ke bahasa Indonesia (misal 'Barat')
    arah_id = ARAH_INGGRIS_KE_ID[cocok_arah.group(1).lower()]
    # Ambil sisa nama wilayah setelah kata arah (misal 'Tanjung Jabung' atau 'Lampung')
    nama_wilayah = cocok_arah.group(2).strip().title()
    # Gabungkan menjadi '<Nama Wilayah> <Arah Indonesia>', contoh: 'Tanjung Jabung Barat'
    return f"{nama_wilayah} {arah_id}"

  # Jika tidak diawali kata arah bahasa Inggris, kembalikan dalam Title Case rapi
  return teks.title()


def uji_normalisasi(filepath: Path):
  # Cek apakah file ada di lokasi yang dimaksud
  if not filepath.exists():
    print(f"File tidak ditemukan: {filepath}")
    return

  # Baca file (lewati baris deskripsi di index 1) sebagai string
  if filepath.suffix.lower() == ".csv":
    df = pd.read_csv(filepath, skiprows=[1], dtype=str)
  else:
    xls = pd.ExcelFile(filepath)
    df = pd.read_excel(xls, sheet_name=xls.sheet_names[0], skiprows=[1], dtype=str)

  # Terapkan fungsi pembersihan ke kolom Province dan Regency and City
  df["Province_clean"] = df["Province"].apply(bersihkan_provinsi)
  df["Regency_City_clean"] = df["Regency and City"].apply(bersihkan_kab_kota)

  # Ambil baris unik yang nilai Regency and City-nya mengalami perubahan
  berubah_kab = df[
      df["Regency and City"].fillna("").str.strip() != df["Regency_City_clean"]
  ][["Regency and City", "Regency_City_clean"]].drop_duplicates()

  print("=== CONTOH PERUBAHAN REGENCY AND CITY ===")
  print(berubah_kab.head(30).to_string(index=False))

  # Cek apakah masih ada kata bahasa Inggris umum yang tersisa di hasil akhir
  pola_inggris = re.compile(r"\b(west|east|north|south|central|southeast|regency|city)\b", re.IGNORECASE)
  sisa_kab = df[df["Regency_City_clean"].str.contains(pola_inggris, na=False)]["Regency_City_clean"].unique()
  sisa_prov = df[df["Province_clean"].str.contains(pola_inggris, na=False)]["Province_clean"].unique()

  print("\n=== CEK SISA KATA BAHASA INGGRIS ===")
  print("Sisa di Regency_City_clean :", sisa_kab.tolist())
  print("Sisa di Province_clean     :", sisa_prov.tolist())


if __name__ == "__main__":
  uji_normalisasi(FILE_PATH)