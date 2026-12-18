# Batik Gupala API

Backend dashboard UMKM Batik Gupala (Express 5, PostgreSQL + pgvector, Better Auth).
Data masuk lewat unggah file ekspor TikTok Shop (bukan cron/API TikTok). File diproses
langsung di request unggah, tanpa message broker.

## Setup

```bash
npm i
cp .env.example .env          # isi BETTER_AUTH_SECRET (min. 32 karakter)
docker compose up -d          # PostgreSQL 16 + pgvector di port 5433
npm run migrate up
npm run dev
```

Cek: `GET http://localhost:3000/api/health`
Cek Docs: `GET http://localhost:3000/docs`

## Struktur

```
db/schema.sql          skema lengkap (acuan; dipakai migrasi awal)
migrations/            node-pg-migrate (ESM)
src/routes/            definisi endpoint
src/controller/        handler request/response
src/services/          alur yang melibatkan beberapa repository (impor file)
src/repositories/      query SQL (node-postgres)
src/validations/       skema zod (query, body, response untuk /docs)
src/middlewares/       auth, validate, upload, error
src/lib/importers/     parser file TikTok Shop (port dari client)
src/lib/cleaning/      aturan pembersihan data (port folder "cleaning data")
src/lib/auth.js        konfigurasi Better Auth
```

## Data Management

Semua endpoint perlu login. Melihat data boleh untuk semua peran; mengubah data hanya superadmin.

| Metode | Path | Peran | Fungsi |
|---|---|---|---|
| POST | `/api/imports` | superadmin | Unggah file (`multipart/form-data`, field `files`, maks. 10 file × 25 MB) |
| GET | `/api/imports` | semua | Riwayat impor (`q`, `jenis`, `status`, `page`, `limit`) |
| GET | `/api/imports/ringkasan` | semua | Kartu ringkasan halaman Impor Data |
| GET | `/api/imports/:id` | semua | Detail batch, baris ditolak, dan profil kualitas file |
| DELETE | `/api/imports/:id` | superadmin | Hapus catatan riwayat (data tetap ada) |
| GET | `/api/data-quality` | semua | Metrik dan masalah kualitas data (`jenis` opsional) |
| DELETE | `/api/data` | superadmin | Kosongkan data bisnis, body `{ "konfirmasi": "KOSONGKAN DATA" }` |

Jenis file dikenali dari nama sheet dan kolomnya, sama dengan client:
`orders` (Semua pesanan), `earnings` (Pendapatan), `unsettled` (Status pembayaran),
`productList` (Product List), dan `invoice` (Biaya Iklan).

Aturan dari folder `cleaning data` yang dipakai saat impor (`src/lib/cleaning/`):

- `bersihkan_pesanan.py`: pembersihan teks dan angka, klasifikasi status/retur
  (disimpan di `item_pesanan.kelompok_status` dan `fase_alur`).
- `bersihkan_wilayah.py`: provinsi dan kabupaten/kota dibakukan ke bahasa Indonesia.
- `cek_kualitas.py`: profil kualitas tiap file disimpan di `riwayat_impor.kualitas`.
- `wrangling.py`: pembersihan ID (akhiran `.0` dari Excel). Data gabungan tidak disimpan
  karena tabel bisa di-join langsung.

## Produk

Katalog per SKU Seller untuk halaman Produk. Melihat boleh untuk semua peran; mengubah hanya superadmin.

| Metode | Path | Peran | Fungsi |
|---|---|---|---|
| GET | `/api/products` | semua | Katalog (`q`, `kategori`, `statusHpp`, `aktif`, `hargaMin/Max`, `hppMin/Max`, `urut`, `arah`, `page`, `limit` maks. 500) |
| GET | `/api/products/ringkasan` | semua | Kartu produk aktif, HPP terisi, rata-rata margin kotor |
| GET | `/api/products/:sellerSku` | semua | Detail produk beserta SKU ID dan variasinya |
| PATCH | `/api/products/:sellerSku` | superadmin | Ubah `sellerSku`, `kodeKategori`, `hargaJual`, `hpp`, `aktif` |
| DELETE | `/api/products/:sellerSku` | superadmin | Hapus dari katalog (pesanan tetap ada) |
| GET | `/api/product-categories` | semua | Daftar kategori dan jumlah produknya |
| POST | `/api/product-categories` | superadmin | Tambah kategori, body `{ "kode": "TAS", "label": "Tas" }` |

`:sellerSku` di path harus di-encode (`encodeURIComponent`), karena SKU Seller berisi spasi.
Nilai yang dihitung server sama dengan rumus client:

- `hargaJual`: transaksi terbaru (harga satuan − diskon penjual per unit); bila belum ada
  transaksi, harga katalog (`sumberHarga` menjelaskan asalnya).
- `terjual`: jumlah − retur, tanpa baris `Batal` dan `Retur / Refund`.
- `margin`: (hargaJual − hpp) / hargaJual, `null` bila HPP belum diisi.

Mengganti SKU Seller ikut memindahkan SKU ID dan pesanannya (`ON UPDATE CASCADE`). Produk yang
dihapus dibuat ulang oleh impor Semua pesanan berikutnya bila SKU Seller-nya masih muncul.

## Pengujian dengan Postman

Koleksi ada di `postman/batik-gupala-api.postman_collection.json`, dengan file sampel
berisi data palsu di `postman/sampel/` (sebagian barisnya sengaja rusak).

1. Jalankan API, lalu jalankan folder **0. Auth** sekali untuk mendaftarkan akun admin dan executive.
2. Jadikan admin superadmin: `UPDATE "user" SET role = 'superadmin' WHERE email = 'admin@uji.local';`
3. Jalankan seluruh koleksi. Lewat Postman CLI, dari folder `postman/`:

   ```bash
   postman collection run batik-gupala-api.postman_collection.json --working-dir .
   ```

   Di Postman desktop, arahkan Settings → General → Working directory ke folder `postman/`
   supaya file sampel terbaca.

Request **Kosongkan semua data** dilewati kecuali variabel `izinkanKosongkan` bernilai `ya`
(misalnya `--env-var izinkanKosongkan=ya`). Folder **7. Hak Akses** mengakhiri sesi dengan logout.

## Catatan

- Jadikan superadmin pertama lewat SQL:
  `UPDATE "user" SET role = 'superadmin' WHERE email = '...';`
  Setelah akun dibuat, matikan sign up publik (`emailAndPassword.disableSignUp`).
- Baris ke-2 ekspor asli "Semua pesanan" adalah deskripsi kolom; parser melewatinya otomatis.
- Jangan commit file CSV/XLSX UMKM (sudah ada di `.gitignore`).
