from pathlib import Path
import pandas as pd

# Tentukan lokasi file data mentah pesanan (ubah nama filenya jika berbeda di folder data_raw)
FILE_PATH = Path("data_raw/Semua pesanan2.xlsx")


def baca_dan_intip_data(filepath: Path):
  # Cek apakah file benar-benar ada di folder yang dimaksud
  if not filepath.exists():
    # Tampilkan pesan error jika file tidak ditemukan
    print(f"File tidak ditemukan: {filepath}")
    # Hentikan fungsi lebih awal agar tidak terjadi error lanjutan
    return

  # Cek ekstensi file: jika berakhiran .csv pakai read_csv, jika Excel (.xlsx) pakai read_excel
  if filepath.suffix.lower() == ".csv":
    # Baca 10 baris pertama saja sebagai teks (dtype=str) agar cepat dan tidak mengubah format asli
    df_preview = pd.read_csv(filepath, nrows=10, dtype=str)
  else:
    # Buka objek file Excel untuk membaca sheet pertamanya
    xls = pd.ExcelFile(filepath)
    # Ambil nama sheet pertama dari file Excel
    sheet_pertama = xls.sheet_names[0]
    # Baca 10 baris pertama saja dari sheet pertama sebagai teks (dtype=str)
    df_preview = pd.read_excel(xls, sheet_name=sheet_pertama, nrows=10, dtype=str)

  # Cetak judul bagian jumlah baris dan kolom pada cuplikan data
  print("=== 1. JUMLAH KOLOM & BARIS CUPLIKAN ===")
  # Tampilkan total kolom yang ada di file
  print(f"Total kolom terbaca : {len(df_preview.columns)}")
  # Tampilkan total baris yang berhasil dibaca pada cuplikan ini
  print(f"Total baris dibaca  : {len(df_preview)}")

  # Cetak judul bagian daftar seluruh nama kolom asli
  print("\n=== 2. DAFTAR NAMA KOLOM ASLI ===")
  # Loop setiap kolom sambil memberi nomor urut mulai dari 1
  for idx, col in enumerate(df_preview.columns, start=1):
    # Cetak nomor urut dan nama kolom persis seperti di file aslinya
    print(f"{idx:2d}. {col}")

  # Cetak judul bagian baris paling atas (biasanya header, baris deskripsi, dan data awal)
  print("\n=== 3. ISI 5 BARIS PERTAMA (TERMASUK BARIS DESKRIPSI JIKA ADA) ===")
  # Loop 5 baris pertama (index 0 sampai 4)
  for i in range(min(5, len(df_preview))):
    # Cetak nomor index baris (ingat: index 0 = baris data pertama setelah header di pandas)
    print(f"\n--- Baris ke-{i} ---")
    # Ambil 5 kolom pertama saja agar cetakan di terminal VS Code tidak terlalu melebar
    cuplikan_baris = df_preview.iloc[i, :5].to_dict()
    # Tampilkan isi pasangan nama_kolom: nilai pada baris tersebut
    print(cuplikan_baris)

  # Cetak judul bagian contoh nilai pada beberapa kolom penting
  print("\n=== 4. CONTOH ISI KOLOM PENTING (BARIS KE-2 S/D KE-6) ===")
  # Tentukan daftar nama kolom penting yang ingin diintip isinya
  kolom_penting = [
      "Order ID",
      "Order Status",
      "Order Substatus",
      "Cancelation/Return Type",
      "Seller SKU",
      "Quantity",
      "Sku Quantity of return",
      "SKU Subtotal After Discount",
      "Province",
      "Regency and City",
      "Created Time",
  ]
  # Saring hanya kolom penting yang memang ada di file aslinya
  kolom_tersedia = [k for k in kolom_penting if k in df_preview.columns]

  # Jika ada minimal 1 kolom penting yang ditemukan
  if kolom_tersedia:
    # Ambil baris ke-2 sampai ke-6 (melewati baris deskripsi di index 0 jika ada) lalu cetak dalam bentuk tabel ringkas
    print(df_preview.loc[1:5, kolom_tersedia].to_string())
  else:
    # Beri tahu jika nama kolom penting tidak cocok dengan nama kolom di file
    print("Nama kolom penting tidak ditemukan—cek daftar nama kolom di bagian #2.")


# Jalankan fungsi hanya jika file ini dijalankan langsung (bukan di-import file lain)
if __name__ == "__main__":
  # Panggil fungsi baca_dan_intip_data dengan path file yang sudah ditentukan di atas
  baca_dan_intip_data(FILE_PATH)