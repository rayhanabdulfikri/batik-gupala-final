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
src/services/          alur yang melibatkan beberapa repository (impor file, piutang)
src/repositories/      query SQL (node-postgres)
src/validations/       skema zod (query, body, response untuk /docs)
src/middlewares/       auth, validate, upload, error
src/lib/importers/     parser file TikTok Shop (port dari client)
src/lib/cleaning/      aturan pembersihan data (port folder "cleaning data")
src/lib/funds/         kalkulator Dana TikTok (salinan dari client)
src/lib/reports/       kalkulator Laporan Keuangan (salinan dari client)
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

## Dana TikTok

Tiga tab halaman Dana TikTok. Hanya membaca data, jadi boleh untuk semua peran yang login.

| Metode | Path | Fungsi |
|---|---|---|
| GET | `/api/funds/receivables` | Piutang: KPI, komposisi status, umur piutang, tren snapshot, daftar piutang per Order ID, dan daftar retur |
| GET | `/api/funds/withdrawals` | Penarikan & Settlement: total Earnings/Withdrawal, Net Movement, seri harian, riwayat transaksi, pembanding Laporan!F6 |
| GET | `/api/funds/ad-invoices` | Biaya Iklan: cakupan invoice vs Product List, total (dengan/tanpa pajak), biaya harian, daftar invoice |

Periode: `dateFrom` dan `dateTo` (YYYY-MM-DD, WIB), atau `days` berisi tanggal-tanggal terpilih
dipisah koma (menggantikan `dateFrom`/`dateTo`; tidak berlaku untuk biaya iklan). Tanpa periode,
piutang dan penarikan memakai seluruh data, sedangkan biaya iklan memakai rentang seluruh invoice.
Piutang difilter menurut tanggal pesanan; penarikan menurut tanggal berhasil (atau tanggal permintaan
bila belum berhasil); biaya iklan menurut tanggal terbit invoice.

Perhitungannya memakai kalkulator yang disalin dari client (`src/lib/funds/`), jadi angkanya sama
dengan halaman Dana TikTok. Bila aturan bisnisnya berubah, ubah di client dan API sekaligus.

- Piutang memakai snapshot Status Pembayaran dengan waktu pengunduhan terbaru. Nominal = estimasi
  penyelesaian di snapshot; pesanan yang belum ada di snapshot bernominal `null`
  (belum direkonsiliasi). Umur piutang dihitung sampai tanggal snapshot.
- Penarikan hanya menghitung transaksi berstatus berhasil dan punya waktu keberhasilan. Nomor
  rekening dikirim tersamar (4 digit terakhir).
- Jenis transaksi penarikan yang kosong di file (misalnya `/`) ditentukan dari tanda nominal saat
  impor: nilai ≥ 0 = Earnings, negatif = Withdrawal.

Pencarian, filter tabel (status, kategori, alasan, dan sebagainya), urutan tabel, dan ekspor CSV/XLSX
dikerjakan di client atas data periode yang dikembalikan.

## Laporan Keuangan

Angka halaman Laporan (siap cetak). Hanya membaca data, jadi boleh untuk semua peran yang login.

| Metode | Path | Fungsi |
|---|---|---|
| GET | `/api/reports/financial` | Order ID per status, penjualan dan omzet, 41 komponen biaya potongan platform, revenue, HPP per kategori, laba kotor, biaya marketing, laba bersih, piutang, dan pencairan dana |

Periode: `dateFrom` dan `dateTo` (YYYY-MM-DD, WIB) menurut tanggal pesanan, ditambah `days` bila
hanya tanggal-tanggal tertentu yang dihitung. Tanpa periode, dipakai rentang seluruh pesanan
(`rentangData` di respons, juga dipakai client sebagai batas pilihan tanggal).

Perhitungannya memakai kalkulator yang disalin dari client (`src/lib/reports/`), jadi angkanya sama
dengan halaman Laporan. Bila aturan bisnisnya berubah, ubah di client dan API sekaligus.

- Omzet = subtotal setelah diskon penjual − dibatalkan − return/refund.
- Rincian 41 komponen biaya diambil per pesanan: snapshot Status Pembayaran terbaru lebih dulu, lalu
  Detail pesanan file Pendapatan. Bila tidak ada keduanya, sheet Laporan file Pendapatan diskalakan
  ke fee periode. Pesanan tanpa data biaya diestimasi 18,7% dari nilai pesanan.
- HPP = HPP per Seller SKU (menu Produk) × unit terjual valid (bukan batal/retur).
- Marketing = total invoice iklan (dengan pajak) pada periode; bila belum ada invoice, dipakai biaya
  kampanye yang dibagi rata per hari aktif.
- Piutang sama dengan total di tab Piutang (Dana TikTok). Pencairan = jumlah penyelesaian
  pembayaran (Detail pesanan) untuk Order ID pada periode.
- Persentase bernilai rasio 0–1, `null` bila pembaginya 0.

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
(misalnya `--env-var izinkanKosongkan=ya`). Folder **9. Hak Akses** mengakhiri sesi dengan logout.

## Catatan

- Jadikan superadmin pertama lewat SQL:
  `UPDATE "user" SET role = 'superadmin' WHERE email = '...';`
  Setelah akun dibuat, matikan sign up publik (`emailAndPassword.disableSignUp`).
- Baris ke-2 ekspor asli "Semua pesanan" adalah deskripsi kolom; parser melewatinya otomatis.
- Jangan commit file CSV/XLSX UMKM (sudah ada di `.gitignore`).
