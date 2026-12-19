# Import Gupala Business Hub ke PostgreSQL

## 1. Siapkan database

Buat database baru, misalnya `gupala_business_hub`.

```sql
CREATE DATABASE gupala_business_hub;
```

`schema.sql` menggunakan PostgreSQL 14+ dan ekstensi **pgvector**. Pastikan pgvector sudah tersedia pada instalasi PostgreSQL. Setelah database dibuat, jalankan `schema.sql` **satu kali** pada database tersebut.

### Opsi A — pgAdmin

1. Buka pgAdmin dan hubungkan ke server PostgreSQL.
2. Klik kanan database `gupala_business_hub` → **Query Tool**.
3. Buka file `schema.sql` dari Query Tool.
4. Pastikan database yang dipilih benar, lalu tekan **Execute (F5)**.
5. Pastikan tabel seperti `pesanan`, `item_pesanan`, `income_detail`, `onhold_unsettled`, dan `riwayat_impor` sudah terbentuk.

### Opsi B — psql di Windows PowerShell

```powershell
createdb -U postgres gupala_business_hub
psql -U postgres -d gupala_business_hub -f "C:\path\ke\schema.sql"
```

Jika database sudah dibuat melalui pgAdmin, jalankan hanya perintah `psql`.

> Jika muncul error `extension "vector" is not available`, pgvector belum terpasang pada server PostgreSQL. Pasang pgvector terlebih dahulu, lalu ulangi `schema.sql`. Jangan mengulang seluruh `schema.sql` pada database yang tabel-tabelnya sudah terbentuk karena file tersebut menggunakan `CREATE TABLE` biasa, bukan migrasi idempotent.

## 2. Siapkan folder project

Contoh struktur folder:

```text
Gupala-Importer/
├── schema.sql
├── import_gupala_postgres.py
├── requirements-import.txt
├── .env.example
├── .env
└── data_raw/
    ├── Semua pesanan-....xlsx
    ├── product_list_....xlsx
    ├── income_....xlsx
    ├── Onhold-....xlsx
    └── Invoice_list_....xlsx
```

Salin file Excel ke `data_raw/`. File `schema.sql` juga boleh disimpan di folder project untuk memudahkan pengelolaan, tetapi SQL-nya dijalankan terpisah seperti langkah 1.

## 3. Pasang dependency Python

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
py -m pip install -r requirements-import.txt
```

Jika PowerShell menolak aktivasi virtual environment, jalankan Python dari environment yang sudah aktif atau atur execution policy sesuai kebijakan komputer.

## 4. Isi koneksi PostgreSQL

Salin `.env.example` menjadi `.env`, kemudian ubah nilainya:

```env
PGHOST=localhost
PGPORT=5432
PGDATABASE=gupala_business_hub
PGUSER=postgres
PGPASSWORD=password_postgresql_kamu
```

Jangan membagikan file `.env` karena berisi password database.

## 5. Validasi sebelum impor

```powershell
py import_gupala_postgres.py --dry-run
```

Mode ini hanya memeriksa format dan header file; tidak menulis data ke database.

Jika file Excel disimpan di folder lain:

```powershell
py import_gupala_postgres.py --dry-run --data-dir "D:\Gupala\data_raw"
```

## 6. Jalankan impor

Setelah `dry-run` selesai dan file yang memang akan diimpor tervalidasi:

```powershell
py import_gupala_postgres.py
```

Atau:

```powershell
py import_gupala_postgres.py --data-dir "D:\Gupala\data_raw"
```

Urutan impor otomatis: Product List → Semua Pesanan → Pendapatan → Onhold → Invoice Iklan. Urutan ini menjaga foreign key, terutama referensi SKU/produk dan detail pendapatan ke pesanan.

## 7. Cek hasil di PostgreSQL

Jalankan query berikut di pgAdmin Query Tool atau psql:

```sql
SELECT 'produk' AS tabel, COUNT(*) AS jumlah FROM produk
UNION ALL SELECT 'laporan_produk', COUNT(*) FROM laporan_produk
UNION ALL SELECT 'performa_produk', COUNT(*) FROM performa_produk
UNION ALL SELECT 'pesanan', COUNT(*) FROM pesanan
UNION ALL SELECT 'item_pesanan', COUNT(*) FROM item_pesanan
UNION ALL SELECT 'income_detail', COUNT(*) FROM income_detail
UNION ALL SELECT 'riwayat_penarikan', COUNT(*) FROM riwayat_penarikan
UNION ALL SELECT 'snapshot_onhold', COUNT(*) FROM snapshot_onhold
UNION ALL SELECT 'onhold_unsettled', COUNT(*) FROM onhold_unsettled
UNION ALL SELECT 'invoice_iklan', COUNT(*) FROM invoice_iklan;

SELECT * FROM riwayat_impor ORDER BY waktu DESC;

SELECT * FROM baris_ditolak_impor ORDER BY id_impor DESC, nomor_baris;
```

## Catatan khusus dari file yang diberikan

- Ekspor `Semua pesanan-2026-11-20...xlsx` mempunyai 65 kolom dan 1.394 baris sumber; file ini valid sebagai ekspor pesanan lengkap.
- `Semua pesanan-2026-12-03...xlsx` hanya mempunyai satu kolom `Order ID`. File ini **tidak** cukup untuk mengisi tabel `pesanan` dan `item_pesanan`; importer akan menolaknya dengan pesan kolom wajib yang hilang. Unduh ulang ekspor **Semua Pesanan** lengkap dari TikTok Shop untuk rentang yang diinginkan.
- Kolom Seller SKU baru hanya dibuat ke `katalog_produk` jika prefix/kategori dapat dipetakan ke `KMJ`, `HEM`, atau `KAIN`. Baris katalog yang sudah ada tidak ditimpa, sehingga nilai HPP manual tidak terhapus saat impor ulang.
- Nilai ID TikTok diproses sebagai teks. Biaya dan nominal diambil dari sumber apa adanya; parser tidak membuat nilai yang tidak ada.
- Impor ulang menggunakan UPSERT pada tabel yang memiliki kunci unik. Snapshot Onhold dengan waktu pengunduhan sama akan diganti, bukan digandakan.
- Script membuat catatan di `riwayat_impor` dan baris bermasalah di `baris_ditolak_impor`.

Script ini sudah diperiksa terhadap header file Excel yang disertakan, tetapi belum dieksekusi pada server PostgreSQL milikmu. Lakukan `--dry-run`, backup database sebelum impor pertama, lalu periksa ringkasan tabel setelah eksekusi.
