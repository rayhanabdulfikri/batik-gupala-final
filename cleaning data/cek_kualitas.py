from pathlib import Path
import pandas as pd

# Tentukan lokasi file data mentah pesanan (sesuaikan jika nama/lokasi file berbeda)
FILE_PATH = Path("data_raw/Semua pesanan2.xlsx")

# Daftar 32 kolom final yang sudah dipilih untuk diolah
SELECTED_COLUMNS = [
    # Identitas dan alur/status pesanan
    "Order ID",
    "Order Status",
    "Order Substatus",
    "Cancelation/Return Type",
    "Normal or Pre-order",
    # Informasi produk dan jumlah barang/retur
    "SKU ID",
    "Seller SKU",
    "Product Name",
    "Variation",
    "Quantity",
    "Sku Quantity of return",
    # Rincian harga, diskon, refund, dan total nilai pesanan
    "SKU Unit Original Price",
    "SKU Subtotal Before Discount",
    "SKU Platform Discount",
    "SKU Seller Discount",
    "SKU Subtotal After Discount",
    # Informasi pengiriman, wilayah, dan pembayaran
    "Tracking ID",
    "Delivery Option",
    "Shipping Provider Name",
    "Province",
    "Regency and City",
    "Payment Method",
    "Weight(kg)",
    "Product Category",
    # Paket, kanal pembelian/pesanan, kreator, dan waktu transaksi
    "Package ID",
    "Purchase Channel",
    "Order Channel",
    "Creator Handle",
    "Created Time",
    "Delivered Time",
    "Order Refund Amount",
    "Order Amount",
]


def muat_data_terpilih(filepath: Path) -> pd.DataFrame:
  # Cek apakah file data mentah tersedia di path yang ditentukan
  if not filepath.exists():
    # Lempar error yang jelas jika file tidak ditemukan
    raise FileNotFoundError(f"File tidak ditemukan: {filepath}")

  # Pilih pembaca file berdasarkan ekstensi (.csv atau Excel)
  if filepath.suffix.lower() == ".csv":
    # Baca seluruh baris CSV sebagai string, sambil melewati baris deskripsi
    df_raw = pd.read_csv(filepath, skiprows=[1], dtype=str)
  else:
    # Buka file Excel untuk mengambil sheet pertama
    xls = pd.ExcelFile(filepath)
    # Baca sheet pertama sebagai string dan lewati baris deskripsi kolom
    df_raw = pd.read_excel(xls, sheet_name=xls.sheet_names[0], skiprows=[1], dtype=str)

  # Bersihkan spasi berlebih pada nama kolom mentah agar pencocokan lebih aman
  df_raw.columns = df_raw.columns.astype(str).str.strip()

  # Saring kolom yang cocok dengan SELECTED_COLUMNS
  kolom_ada = [col.strip() for col in SELECTED_COLUMNS if col.strip() in df_raw.columns]
  # Catat kolom mana saja yang belum cocok agar mudah dicek
  kolom_hilang = [col.strip() for col in SELECTED_COLUMNS if col.strip() not in df_raw.columns]

  # Tampilkan informasi pencocokan kolom di awal
  print(f"Kolom cocok ditemukan : {len(kolom_ada)}/{len(SELECTED_COLUMNS)}")
  # Jika ada kolom yang tidak cocok, tampilkan daftarnya
  if kolom_hilang:
    print("Kolom tidak cocok     :", kolom_hilang)

  # Kembalikan salinan DataFrame khusus kolom yang cocok
  return df_raw[kolom_ada].copy()


def cek_kualitas_data(df: pd.DataFrame):
  # Cetak header bagian ringkasan ukuran data dan duplikasi
  print("\n=== 1. RINGKASAN BARIS, KOLOM & DUPLIKASI ===")
  # Tampilkan jumlah total baris data
  print(f"Total baris data          : {len(df)}")
  # Tampilkan jumlah kolom terpilih yang berhasil masuk
  print(f"Total kolom terpilih      : {len(df.columns)}")
  # Hitung berapa baris yang sama persis di seluruh kolom terpilih
  print(f"Duplikat baris penuh     : {df.duplicated().sum()}")
  # Hitung jumlah Order ID unik jika kolom Order ID tersedia
  if "Order ID" in df.columns:
    print(f"Jumlah Order ID unik      : {df['Order ID'].nunique(dropna=True)}")

  # Cetak header bagian pengecekan nilai kosong per kolom
  print("\n=== 2. CEK NILAI KOSONG PER KOLOM ===")
  # Loop setiap kolom untuk menghitung jumlah & persentase nilai kosong
  for col in df.columns:
    # Ubah ke string dan hilangkan spasi di awal/akhir
    bersih_str = df[col].fillna("").astype(str).str.strip()
    # Hitung nilai kosong, string 'nan'/'None', atau tanda '-'
    jml_kosong = bersih_str.isin(["", "nan", "None", "-"]).sum()
    # Hitung persentase nilai kosong terhadap total baris
    persen = (jml_kosong / len(df) * 100) if len(df) > 0 else 0.0
    # Cetak nama kolom, jumlah kosong, dan persentasenya
    print(f"- {col:<30}: {jml_kosong:>5} ({persen:5.1f}%)")

  # Cetak header bagian nilai unik status dan tipe pembatalan/retur
  print("\n=== 3. NILAI UNIK STATUS & BATAL/RETUR ===")
  # Daftar kolom status/retur yang ingin diperiksa distribusinya
  kolom_status = ["Order Status", "Order Substatus", "Cancelation/Return Type"]
  # Loop setiap kolom status jika tersedia di DataFrame
  for col in kolom_status:
    if col in df.columns:
      print(f"\n[{col}]")
      vc = df[col].fillna("").astype(str).str.strip().replace("", "(Kosong)").value_counts()
      print(vc.to_string())

  # Cetak header bagian variasi penulisan wilayah
  print("\n=== 4. CONTOH VARIASI WILAYAH (20 TERATAS) ===")
  # Loop kolom Province dan Regency and City untuk melihat variasi penulisan
  for col in ["Province", "Regency and City"]:
    if col in df.columns:
      print(f"\n[{col}]")
      vc_wilayah = (
          df[col].fillna("").astype(str).str.strip().replace("", "(Kosong)").value_counts().head(20)
      )
      print(vc_wilayah.to_string())

  # Cetak header bagian pengecekan kewajaran angka kuantitas dan retur
  print("\n=== 5. CEK KEWAJARAN QUANTITY & RETURN ===")
  # Pastikan kedua kolom tersedia sebelum dikonversi ke numerik
  if "Quantity" in df.columns and "Sku Quantity of return" in df.columns:
    # Konversi Quantity menjadi angka (nilai tak valid jadi NaN lalu 0)
    qty = pd.to_numeric(df["Quantity"], errors="coerce").fillna(0)
    # Konversi Sku Quantity of return menjadi angka (nilai tak valid jadi 0)
    ret = pd.to_numeric(df["Sku Quantity of return"], errors="coerce").fillna(0)
    # Hitung baris dengan Quantity <= 0
    print(f"Quantity <= 0                    : {(qty <= 0).sum()}")
    # Hitung baris yang memiliki retur (return > 0)
    print(f"Sku Quantity of return > 0       : {(ret > 0).sum()}")
    # Hitung baris janggal di mana jumlah retur melebihi jumlah beli
    print(f"Return > Quantity (perlu dicek)  : {(ret > qty).sum()}")
  else:
    # Beri informasi jika kolom Quantity atau Sku Quantity of return belum terbaca
    print("Kolom Quantity atau Sku Quantity of return belum ditemukan di DataFrame.")


# Jalankan blok utama hanya ketika file dieksekusi langsung
if __name__ == "__main__":
  # Muat data kolom terpilih dari file mentah
  df_pilih = muat_data_terpilih(FILE_PATH)
  # Jalankan pemeriksaan kualitas data di terminal
  cek_kualitas_data(df_pilih)