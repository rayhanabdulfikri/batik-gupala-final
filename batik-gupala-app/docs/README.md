# Gupala Business Hub

**Dashboard Finansial TikTok Shop untuk UMKM Batik Gupala**

![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7.3-646CFF?logo=vite&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3-7952B3?logo=bootstrap&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-20.19%2B%20%7C%2022.12%2B-339933?logo=node.js&logoColor=white)

Gupala Business Hub adalah aplikasi web (Front-End) yang membantu pemilik Batik Gupala memantau penjualan, laba rugi, piutang, dan penarikan dana TikTok Shop dari satu dashboard. Pemilik cukup mengunggah file ekspor `.xlsx` atau `.csv` dari TikTok Shop Seller Center. Seluruh angka dihitung otomatis, sehingga rekap manual di spreadsheet tidak diperlukan lagi.

Proyek ini dikerjakan oleh tim `a26-cs152` pada program **Asah 2026 (led by Dicoding, supported by GoTo)**.

---

## Daftar Isi

1. [Tentang Aplikasi](#1-tentang-aplikasi)
2. [Fitur](#2-fitur)
3. [Teknologi](#3-teknologi)
4. [Prasyarat](#4-prasyarat)
5. [Cara Clone Repositori](#5-cara-clone-repositori)
6. [Cara Menjalankan di Lokal](#6-cara-menjalankan-di-lokal)
7. [Login dan Akun](#7-login-dan-akun)
8. [Panduan Penggunaan](#8-panduan-penggunaan)
9. [Format File yang Didukung](#9-format-file-yang-didukung)
10. [Aturan Perhitungan](#10-aturan-perhitungan)
11. [Aturan Data Product List](#11-aturan-data-product-list)
12. [Struktur Proyek](#12-struktur-proyek)
13. [Arsitektur dan Penyimpanan Data](#13-arsitektur-dan-penyimpanan-data)
14. [Hak Akses (RBAC)](#14-hak-akses-rbac)
15. [Integrasi dengan Back-End](#15-integrasi-dengan-back-end)
16. [Mode Demo dan Persiapan Produksi](#16-mode-demo-dan-persiapan-produksi)
17. [Deployment](#17-deployment)
18. [Kualitas Kode dan Konvensi](#18-kualitas-kode-dan-konvensi)
19. [Pemecahan Masalah](#19-pemecahan-masalah)
20. [Batasan yang Perlu Diketahui](#20-batasan-yang-perlu-diketahui)
21. [Tim dan Kredit](#21-tim-dan-kredit)

---

## 1. Tentang Aplikasi

### Latar belakang

Data transaksi TikTok Shop dapat diekspor, tetapi hasilnya masih berupa data mentah. Sebelumnya, pemilik Batik Gupala memindahkan data itu secara manual ke spreadsheet untuk menghitung revenue dan metrik lain. Prosesnya berulang dan melelahkan, dan spreadsheet menjadi lambat karena data terus menumpuk.

### Solusi

Gupala Business Hub menggantikan spreadsheet tersebut. Pemilik mengunggah file ekspor TikTok Shop, lalu aplikasi:

- mengenali jenis file secara otomatis (pesanan, pendapatan, status pembayaran, Product List, atau Invoice),
- memvalidasi baris data dan menolak baris yang tidak valid dengan alasan yang jelas,
- menggabungkan data tanpa menggandakan transaksi saat file yang sama diunggah ulang,
- menghitung revenue, laba kotor, laba bersih, piutang, dan arus dana,
- menyajikan hasilnya dalam dashboard, grafik, tabel, dan laporan yang dapat diunduh.

### Pengguna

Pengguna utama adalah **Owner (Executive)** Batik Gupala. Owner dapat mengundang anggota tim lain melalui menu Manajemen Pengguna.

### Cakupan versi ini

| Termasuk | Tidak termasuk |
|---|---|
| Impor file ekspor TikTok Shop (`.xlsx`, `.xls`, `.csv`) | Sinkronisasi otomatis lewat API TikTok Shop |
| Dashboard, analitik, laporan keuangan, piutang, dan penarikan dana | Integrasi Shopee |
| Pengelolaan HPP produk dan pengeluaran toko | Pengelolaan stok dan pesanan reseller |
| Manajemen pengguna dengan pembatasan menu per peran | ERP lengkap (penggajian, akuntansi menyeluruh) |
| Ekspor laporan ke PDF (cetak), Excel, dan CSV | Prediksi penjualan dan rekomendasi strategi berbasis AI |

Rencana awal tim menyebut sinkronisasi harian lewat API TikTok Shop. Karena akun pengembang dan otorisasi toko belum tersedia, jalur data pada versi ini adalah **unggah manual oleh seller**. Seluruh file diproses di browser pengguna.

---

## 2. Fitur

### Dashboard dan analitik

| Fitur | Keterangan |
|---|---|
| **Ringkasan** | Kartu Omzet, Revenue, HPP, GPM, Total Fee, Cost/Product, Revenue/Product, dan Net Profit/Product, ditambah Jumlah order, Unit terjual, serta Pembatalan. Tren pendapatan harian untuk periode terpilih (tanpa pembanding), ranking produk (nominal omzet, qty, % omzet), produk terjual per jenis (Kemeja, Hem, Kain), ringkasan piutang, ringkasan penarikan, 5 produk terlaris, insight bisnis, dan aktivitas terbaru. Perbandingan antarperiode ada di tab **Perbandingan & Laba** pada Analitik. |
| **Transaksi** | Daftar pesanan dengan pencarian (ID pesanan, produk, SKU), filter ganda (status, kanal, provinsi, nilai pesanan), pengurutan, paginasi, rincian pesanan, hapus pesanan, dan ekspor CSV. |
| **Analitik** | Enam tab: Product Performance, Channel Performance, Marketing Funnel, Creator Performance, Advertising Performance, dan Perbandingan & Laba. **Advertising Performance** menampilkan biaya iklan, ROAS (blended), MER, ACoS, CPA per order, Cost/Product, Revenue/Product, Net Profit/Product, laba kotor, laba bersih setelah iklan, dan BEP ROAS pada periode yang sama dengan Product List. Tab terakhir memakai **Periode A dan B yang dapat diatur bebas**: tabel seluruh metrik Ringkasan (omzet, revenue, HPP, GPM, margin, total fee, cost/revenue/net profit per produk), grafik Perbandingan Omzet dan Perbandingan Laba Kotor, revenue per kelompok, ukuran, laba bersih harian, provinsi, dan kanal. |
| **Produk** | Katalog produk per **SKU ID** (Seller SKU dari file pesanan) dengan HPP per unit, status HPP, margin kotor, ubah HPP, pencarian, dan filter ganda. Produk masuk otomatis dari file yang diimpor. |
| **Laporan Keuangan** | Laporan siap cetak (A4, PDF lewat dialog cetak) untuk **periode bebas**: jumlah Order ID dan substatus, penjualan, pembatalan/retur, 41 komponen biaya potongan platform, revenue, HPP, laba kotor, biaya marketing, laba bersih, dan rekonsiliasi piutang/pencairan. Tab Pengeluaran toko sudah dihapus. |
| **Dana TikTok** | Tiga tab. **Piutang**: posisi saldo piutang dari snapshot Status Pembayaran, umur piutang (aging), tren antar-snapshot, dan daftar detail per Order ID. **Penarikan & Settlement**: Earnings (dana masuk saldo TikTok) dan Withdrawal (dana ditarik ke bank), arus kas bersih, tren, dan riwayat transaksi. **Biaya Iklan**: riwayat invoice biaya iklan (biaya w/o tax, pajak, w/ tax, status), biaya iklan harian, dan penanda kecocokan rentang dengan Product List. |

### Manajemen data

| Fitur | Keterangan |
|---|---|
| **Impor Data** | Unggah beberapa file sekaligus dengan drag and drop. Jenis file dikenali otomatis. |
| **Riwayat Impor** | Daftar batch impor, status (Selesai, Sebagian, Gagal), jumlah baris baru, diperbarui, dan ditolak. |
| **Kualitas Data** | Skor kelengkapan, validitas, duplikat, konsistensi skema, dan daftar masalah beserta rekomendasi. |

### Sistem dan pengalaman pengguna

| Fitur | Keterangan |
|---|---|
| **Pengaturan** | Foto profil, nama, email, kata sandi, profil bisnis, mata uang (IDR/USD), zona waktu, preferensi notifikasi, dan status autentikasi dua faktor. |
| **Manajemen Pengguna** | Undang, ubah, aktifkan/nonaktifkan, dan hapus anggota. Tersedia matriks hak akses. |
| **Filter periode** | Bulan terbaru, Bulan sebelumnya, 7 hari terakhir, 30 hari terakhir, Semua data, atau pilih tanggal bebas lewat kalender. |
| **Sidebar fleksibel** | Dapat diciutkan menjadi mode ikon, lebar dapat ditarik (208 sampai 420 px), grup menu dapat dibuka/tutup, dan menjadi drawer di layar mobile. |
| **Notifikasi dan toast** | Lonceng aktivitas bisnis, notifikasi hasil aksi, dan dialog konfirmasi sebelum menghapus. |
| **Panduan** | Tombol Panduan di sidebar membuka lima langkah singkat memakai aplikasi. |
| **Responsif** | Nyaman dipakai di desktop, tablet, dan mobile. Tabel dapat digulir dan difokus dengan keyboard. |

---

## 3. Teknologi

| Kategori | Teknologi |
|---|---|
| Framework UI | React 18.3 dengan Hooks dan Context API |
| Build tool | Vite 7.3 |
| Routing | React Router DOM 7 |
| Styling | Bootstrap 5.3 dan CSS kustom (`src/styles/style.css`) dengan satuan `rem` dan `clamp()` |
| Grafik | Recharts 2.15 |
| Baca dan tulis Excel/CSV | SheetJS (`xlsx` 0.18) |
| Ikon | Lucide React |
| Font | Inter Variable (`@fontsource-variable/inter`) |
| Kualitas kode | ESLint 9 dan Prettier 3 |

Aplikasi ini adalah Single Page Application. Halaman dimuat bertahap (lazy loading), dan pustaka `xlsx` hanya dimuat saat pengguna mengimpor atau mengekspor file.

---

## 4. Prasyarat

| Perangkat lunak | Versi | Keterangan |
|---|---|---|
| Node.js | 20.19 atau lebih baru, atau 22.12 atau lebih baru | Disarankan versi LTS 22. Vite 7 tidak berjalan di Node versi lebih lama. |
| npm | Ikut terpasang bersama Node.js | Dipakai untuk memasang dependensi. |
| Git | Versi terbaru | Untuk clone repositori. |
| Browser | Chrome, Edge, Firefox, atau Safari versi terbaru | Penyimpanan data memakai `localStorage`. |

Periksa versi yang terpasang:

```bash
node -v
npm -v
git --version
```

### Memasang Node.js dan Git

**Windows**

- Node.js: unduh installer LTS dari <https://nodejs.org>, atau jalankan `winget install OpenJS.NodeJS.LTS` di Command Prompt.
- Git: unduh dari <https://git-scm.com/download/win>, atau jalankan `winget install Git.Git`.
- Tutup lalu buka kembali Command Prompt setelah instalasi agar perintah `node` dan `git` dikenali.

**macOS**

```bash
# Pasang Homebrew bila belum ada (lihat https://brew.sh), lalu:
brew install node git
```

Alternatif untuk mengelola beberapa versi Node.js memakai nvm:

```bash
nvm install 22
nvm use 22
```

---

## 5. Cara Clone Repositori

Ganti `<username>` dengan nama akun atau organisasi GitHub tempat repositori disimpan.

### Dengan HTTPS (Windows dan macOS)

```bash
git clone https://github.com/<username>/batik-gupala-app.git
cd batik-gupala-app
```

### Dengan SSH

```bash
git clone git@github.com:<username>/batik-gupala-app.git
cd batik-gupala-app
```

### Tanpa Git (unduh ZIP)

1. Buka halaman repositori di GitHub.
2. Klik **Code**, lalu **Download ZIP**.
3. Ekstrak file ZIP, lalu buka folder hasil ekstraksi di terminal.

### Repositori Back-End

Back-End dikembangkan terpisah di repositori `batik-gupala-api`. Kedua repositori berdiri sendiri dan dapat dikerjakan masing-masing. Lihat [Integrasi dengan Back-End](#15-integrasi-dengan-back-end) untuk cara menghubungkannya.

---

## 6. Cara Menjalankan di Lokal

### Windows (Command Prompt atau PowerShell)

```bat
git clone https://github.com/<username>/batik-gupala-app.git
cd batik-gupala-app
npm install
npm run dev
```

### macOS (Terminal)

```bash
git clone https://github.com/<username>/batik-gupala-app.git
cd batik-gupala-app
npm install
npm run dev
```

Setelah server berjalan, buka **<http://localhost:5173>** di browser. Terminal menampilkan alamat `Local` dan `Network`. Alamat `Network` dapat dibuka dari perangkat lain di jaringan Wi-Fi yang sama, misalnya untuk menguji tampilan di ponsel. Windows dapat menampilkan peringatan firewall saat pertama kali. Pilih izinkan untuk jaringan pribadi.

Untuk menghentikan server, tekan `Ctrl + C` di terminal.

> Untuk instalasi yang persis sama dengan `package-lock.json` (misalnya di server CI atau Docker), gunakan `npm ci`.

### Perintah npm

| Perintah | Fungsi |
|---|---|
| `npm install` | Memasang seluruh dependensi. |
| `npm ci` | Memasang dependensi sesuai `package-lock.json` secara persis. |
| `npm run dev` | Menjalankan server pengembangan di `http://localhost:5173` (hot reload). |
| `npm run build` | Membuat versi produksi ke folder `dist/`. |
| `npm run preview` | Menjalankan hasil build di `http://localhost:4173` untuk pengecekan sebelum deploy. |
| `npm run lint` | Memeriksa kode dengan ESLint. |
| `npm run format` | Merapikan `src/**/*.{js,jsx,css}` dengan Prettier (aturan di `.prettierrc.json`). |
| `npm run build:seed` | Membuat ulang data contoh `src/dummy/seed-tiktok.json` dari tiga file Excel TikTok Shop (lihat [bagian 16](#16-mode-demo-dan-persiapan-produksi)). |

Menjalankan di port lain bila `5173` sedang dipakai:

```bash
npm run dev -- --port 5174
```

### Variabel lingkungan (opsional)

Buat berkas `.env` di folder utama bila perlu mengubah alamat Back-End:

```env
VITE_API_URL=http://localhost:3000
```

Nilai bawaan adalah `http://localhost:3000`. Saat ini variabel ini hanya dipakai untuk mengambil kurs saat mata uang USD dipilih. Bila layanan kurs tidak tersedia, aplikasi memakai kurs cadangan. Nilai `VITE_API_URL` ditanam saat `npm run build`, jadi build ulang setelah mengubahnya.

---

## 7. Login dan Akun

Buka aplikasi, lalu masuk dengan email dan kata sandi. Email harus berformat valid dan kata sandi minimal 6 karakter. Tersedia ikon mata untuk menampilkan atau menyembunyikan kata sandi.

**Akun demo untuk pengujian**

| Nama | Email | Kata sandi | Peran |
|---|---|---|---|
| Sasongko Bagaskoro | `executive@gupala.id` | `gupala123` | Executive |

Kotak **Akun demo** di halaman login mengisi kolom email dan kata sandi secara otomatis. Ganti kata sandi akun ini lewat **Pengaturan** dan hapus kotak akun demo sebelum aplikasi dipakai dengan data asli (lihat [bagian 16](#16-mode-demo-dan-persiapan-produksi)).

Akun tambahan dibuat lewat **Manajemen Pengguna**. Lupa kata sandi? Hubungi Executive untuk mengatur ulang.

---

## 8. Panduan Penggunaan

### 8.1 Alur singkat

```
1. Siapkan file ekspor dari TikTok Shop Seller Center
        |
2. Menu Impor Data -> seret file ke area unggah
        |
3. Menu Produk -> isi HPP tiap produk (agar laba dan margin akurat)
        |
4. Pilih periode di bagian atas -> baca Ringkasan, Analitik, dan Laporan
        |
5. Menu Laporan Keuangan -> unduh atau cetak laporan
```

### 8.2 Menyiapkan file dari TikTok Shop

Unduh lima jenis ekspor dari Seller Center. Tiga jenis pertama dibutuhkan untuk laporan keuangan, Product List dipakai untuk analitik pemasaran, dan Invoice dipakai untuk biaya iklan.

| Jenis file | Dipakai untuk | Wajib untuk |
|---|---|---|
| Semua pesanan | Transaksi, omzet, revenue, produk terlaris, provinsi, kanal | Ringkasan, Transaksi, Laporan |
| Pendapatan | Biaya platform aktual, penyelesaian dana, riwayat penarikan | Biaya platform akurat, Dana TikTok (tab Penarikan & Settlement) |
| Status pembayaran | Snapshot piutang yang belum cair dan komponen biaya platform | Dana TikTok (tab Piutang), Total Fee |
| Product List | Performa produk, kanal, dan funnel pemasaran | Tab Analitik pemasaran |
| Invoice | Biaya iklan (`Invoice amount (w/ tax)`) untuk Cost/Product, ROAS, dan MER | Cost/Product, Net Profit/Product, Dana TikTok (tab Biaya Iklan) |

Gunakan file asli hasil ekspor tanpa mengubah nama sheet atau judul kolom. Detail pengenalan file ada di [bagian 9](#9-format-file-yang-didukung).

### 8.3 Mengimpor data

1. Buka **Impor Data** pada grup DATA MANAGEMENT di sidebar.
2. Seret satu atau beberapa file ke area **Unggah file**, atau klik **Pilih file**.
3. Tunggu proses selesai. Setiap file menampilkan hasil: `baru`, `diperbarui`, dan `ditolak`.
4. Buka **Riwayat Impor** untuk melihat batch, atau **Kualitas Data** untuk memeriksa masalah.

Ketentuan impor:

- Format `.xlsx`, `.xls`, atau `.csv`, ukuran maksimal **25 MB** per file.
- Data pribadi pembeli (nama, telepon, alamat) **tidak dibaca dan tidak disimpan**.
- Mengimpor file yang sama lagi **tidak menggandakan data**. Baris yang sudah ada dihitung sebagai `diperbarui`.
- Baris yang tidak lolos validasi dihitung sebagai `ditolak`. Status batch menjadi **Sebagian**.
- Produk baru yang ditemukan di file pesanan otomatis masuk ke katalog dengan HPP kosong.
- Riwayat impor menyimpan 30 batch terbaru.

### 8.4 Mengatur periode

Pemilih periode berada di topbar. Pilihan bawaan dihitung dari **tanggal data terbaru**, bukan dari tanggal hari ini, karena data berasal dari file ekspor.

| Pilihan | Rentang |
|---|---|
| Bulan terbaru | Awal bulan sampai tanggal data terbaru |
| Bulan sebelumnya | Satu bulan penuh sebelum bulan data terbaru |
| 7 hari terakhir | 7 hari sampai tanggal data terbaru |
| 30 hari terakhir | 30 hari sampai tanggal data terbaru |
| Semua data | Seluruh rentang data yang pernah diimpor |
| Pilih tanggal | Pilih tanggal bebas di kalender (dalam satu bulan), lalu klik **Terapkan** |

Pada pilihan tanggal bebas, tanggal berurutan tampil sebagai satu rentang dan tanggal terputus tetap dihitung per hari. Label ringkas tampil dalam format seperti `1–3, 10–12 Okt 2026`.

Periode pembanding ditentukan otomatis: jika rentang berada dalam satu bulan, pembandingnya adalah **hari yang sama pada bulan sebelumnya**. Selain itu, pembandingnya adalah rentang dengan jumlah hari yang sama tepat sebelum periode terpilih.

### 8.5 Panduan per halaman

#### Ringkasan

- Empat kartu: Revenue, Jumlah order, Unit terjual, dan Pembatalan (beserta persentasenya).
- **Tren pendapatan**: grafik harian periode berjalan dibandingkan periode pembanding.
- **Perbandingan periode**: revenue pembanding, revenue berjalan, selisih pendapatan, dan posisi Piutang TikTok.
- **Ringkasan Piutang TikTok** dan **Ringkasan Penarikan & Settlement** dengan tautan ke halaman rincian.
- **Produk terlaris**: lima produk dengan revenue tertinggi beserta kontribusinya.
- **Insight bisnis (AI INSIGHT)**: kalimat ringkas hasil olahan angka dashboard, misalnya kenaikan revenue, kontribusi produk teratas, tingkat pembatalan, dan produk tanpa HPP.
- **Aktivitas terbaru**: lima aktivitas terakhir dengan bullet berwarna (hijau untuk berhasil atau impor, merah untuk gagal atau hapus, emas untuk perubahan lain).

#### Transaksi

- Kartu ringkasan: Total pendapatan, Pesanan selesai, Unit terjual, dan Dibatalkan.
- Cari berdasarkan ID pesanan, nama produk, atau SKU. Kolom pencarian di topbar langsung membuka halaman ini dengan kata kunci terisi.
- **Filter** mencakup status pesanan, kanal pesanan, provinsi, dan rentang nilai pesanan.
- **Urutkan**: Terbaru, Terlama, Revenue tertinggi, atau Revenue terendah.
- Klik ikon rincian untuk melihat barang dalam pesanan (produk, ukuran, jumlah), total dibayar pembeli, biaya platform, dan revenue bersih. Pesanan dapat dihapus dari jendela rincian setelah konfirmasi.
- Tombol **Ekspor CSV** mengunduh `transaksi-gupala.csv` sesuai filter yang aktif.

#### Analitik

Enam tab pada halaman ini:

| Tab | Isi |
|---|---|
| **Product Performance** | Top 10 produk berdasarkan GMV, unit terjual, pesanan SKU, dan pengembalian dana. Tabel peringkat dengan pencarian nama/ID produk dan pilihan pengurutan (GMV, produk terjual, pesanan SKU, pesanan, AOV, pengembalian dana). Pemeriksaan kualitas data Product List. |
| **Channel Performance** | Perbandingan LIVE Penjual, Video Penjual, Kreator/Afiliasi, dan Kartu Produk, ditambah Store Tab secara terpisah. Grafik kontribusi GMV per kanal utama. |
| **Marketing Funnel** | Impresi, klik, tambah ke keranjang, dan pesanan SKU. Metrik unik dan non-unik ditampilkan terpisah. |
| **Creator Performance** | Agregat GMV kreator/afiliasi, perbandingan GMV LIVE dan video, aktivitas konten, dan 10 produk teratas berdasarkan GMV kreator. |
| **Advertising Performance** | Advertising Spend, Attributed Advertising Revenue, dan ROAS. Bila datanya belum ada, tab menampilkan keterangan "belum tersedia". |
| **Perbandingan & Laba** | Bandingkan dua periode (A dan B) pada revenue, jumlah order, unit terjual, revenue per pcs, dan nilai rata-rata order beserta selisih dan persentase perubahan. Juga revenue per jenis/motif, penjualan per ukuran, laba bersih harian, provinsi teratas, dan kanal penjualan. Hasil perbandingan dapat diekspor ke CSV. |

Tab Product Performance, Channel Performance, Marketing Funnel, dan Creator Performance memiliki filter **Periode Laporan** (memilih laporan Product List yang pernah diimpor) dan **Filter Produk**. Tab ini membaca data dari file Product List, bukan dari filter periode di topbar.

Tab Creator Performance juga memiliki bagian atribusi per Creator Handle dari file Semua pesanan. Bagian ini tampil bila kolom handle kreator tersedia pada data pesanan. Jika tidak, tampil keterangan bahwa field belum tersedia.

#### Produk

- Tiga kartu: Produk aktif, HPP terisi, dan Rata-rata margin kotor.
- Katalog berisi satu baris per **SKU ID**, yaitu nilai kolom `Seller SKU` pada file Semua pesanan (contoh `KMJ-MARTANDA PUTIH - M`). Produk tidak ditambahkan manual: baris baru muncul otomatis saat file pesanan diimpor.
- Kolom pencarian mencari berdasarkan SKU ID, sehingga mengetik `KMJ`, `HEM`, atau `KAIN` menampilkan SKU dengan awalan tersebut.
- Klik ikon pensil untuk mengubah harga jual, HPP, dan status aktif. Harga jual harus lebih dari 0 dan HPP 0 atau lebih.
- Jenis produk: **Kemeja**, **Hem**, dan **Kain**.
- Status HPP: produk dengan HPP kosong ditandai **Belum diisi** dan margin ditampilkan sebagai "Belum tersedia".
- Produk dapat dinonaktifkan atau dihapus. Menghapus produk dari katalog tidak mengubah riwayat transaksi.

#### Laporan Keuangan

Halaman ini menampilkan **satu laporan keuangan siap cetak** (bukan lagi dua tab). Tab Pengeluaran toko sudah dihapus, dan alamat lama `/expenses` diarahkan ke `/reports`. Tab lama `?tab=expenses` tidak lagi dikenali.

- **Periode cetak bebas**: pilih tanggal **Dari** dan **Ke** di atas laporan. Bawaannya mengikuti periode topbar; tombol **Ikuti periode topbar** mengembalikannya. Periode pilihan berlaku untuk seluruh angka laporan tanpa mengubah filter topbar halaman lain. Tanggal dibatasi rentang data pesanan, dan tanggal awal harus lebih awal atau sama dengan tanggal akhir.
- Tombol **Cetak / Simpan PDF** membuka dialog cetak browser (pilih **Save as PDF**). Tata letak A4 portrait, monokrom, tanpa sidebar/topbar/tombol, dan header tabel rincian diulang saat laporan lebih dari satu halaman.
- Urutan section: header laporan (judul, nama perusahaan, tanggal laporan, dari, ke, platform, mata uang, pembaruan data), **TOTAL ORDER ID**, **ORDER SUBSTATUS**, **PENJUALAN**, **PEMBATALAN & PENGEMBALIAN PEMESANAN**, **BIAYA POTONGAN PLATFORM**, **REVENUE**, **HARGA POKOK PENJUALAN (HPP)**, **LABA KOTOR**, **BIAYA OPERATIONAL MARKETING**, **LABA BERSIH**, dan **REKONSILIASI ARUS DANA**.
- **BIAYA POTONGAN PLATFORM** menampilkan seluruh **41 komponen** biaya/potongan platform dengan nominal bertanda (biaya negatif, penggantian/subsidi positif) dan persentase terhadap Total penjualan laporan. Komponen bernilai Rp0 tetap tampil. Rincian diambil dari file Pendapatan; bila rincian belum tersedia, laporan memakai total alokasi fee per pesanan dan memberi keterangan.
- Angka yang masih estimasi atau belum tervalidasi diberi catatan (misalnya selisih Total Fee periode dengan rincian komponen file Pendapatan, SKU tanpa HPP, dan rincian jenis iklan yang belum tersedia).
- **Pencairan Dana TikTok** pada section REKONSILIASI ARUS DANA dihitung dari file `income_*`: jumlah kolom **Jumlah Penyelesaian Pembayaran** (sheet *Detail pesanan*) untuk setiap **ID Pesanan/Penyesuaian** yang berelasi dengan kolom **Order ID** pada file `Semua_pesanan_*` di periode laporan. Baris penyesuaian tanpa Order ID terkait tidak diikutkan, dan laporan menyebutkan berapa Order ID periode yang memiliki baris penyelesaian.

#### Dana TikTok

Halaman ini memiliki tiga tab. Tab aktif tercermin di alamat (`/funds?tab=receivables`, `/funds?tab=withdrawals`, dan `/funds?tab=advertising`). Alamat lama `/receivables` dan `/withdrawals` diarahkan otomatis. Setiap tab memakai sumber data dan filter yang berbeda, sehingga angkanya tidak dicampur.

**Tab Piutang**

Piutang adalah posisi saldo pada satu waktu (snapshot), sehingga **tidak dicampur dengan omzet harian**.

- Enam kartu: Total Piutang TikTok, Jumlah Order ID Piutang, Perlu Dikirim, Sedang Transit, Terkirim Menunggu Penyelesaian, dan Piutang Melewati Estimasi.
- Grafik: komposisi piutang berdasarkan status, umur piutang (0–1 hari, 2–3 hari, lebih dari 3 hari), dan tren nominal antar-snapshot.
- Tabel **Daftar Detail Piutang TikTok** dengan pencarian, filter ganda (status piutang, substatus, umur, alasan penunggakan, metode pembayaran, nominal), pengurutan, rincian per pesanan, dan ekspor CSV atau Excel.
- Pesanan yang tidak ditemukan pada file Status Pembayaran ditandai **Nominal belum direkonsiliasi**.
- Pesanan retur atau pengembalian dana ditampilkan di bagian terpisah dan tidak dihitung sebagai piutang penjualan normal.

**Tab Penarikan & Settlement**

- **Earnings** adalah dana penyelesaian pesanan yang masuk ke saldo TikTok. Dana ini belum tentu sudah masuk bank.
- **Withdrawal** adalah dana yang ditarik dari saldo TikTok ke rekening bank.
- Hanya transaksi berstatus berhasil yang dihitung sebagai realisasi. Transaksi pending atau bermasalah dihitung terpisah.
- Enam kartu: Total Earnings, Total Withdrawal, Net Movement, jumlah transaksi Earnings, jumlah transaksi Withdrawal, dan Transaksi Pending/Bermasalah.
- Pembanding dengan nilai `Jumlah penyelesaian pembayaran` pada sheet Laporan file Pendapatan.
- Grafik: Tren Earnings, Tren Withdrawal, Perbandingan Earnings vs Withdrawal, dan Arus Kas Bersih.
- Tabel riwayat dengan pencarian, filter jenis, status, rentang tanggal, pengurutan, rincian transaksi, dan ekspor CSV/Excel. Nomor rekening bank ditampilkan tersamar (contoh `BCA ****1234`).

**Tab Biaya Iklan**

- Sumbernya file **Invoice** TikTok Shop (`Invoice No.`, `Issue date`, `Invoice amount (w/o tax)`, `Total tax amount`, `Invoice amount (w/ tax)`, `Invoice status`, `Payment status`).
- Empat kartu: Total biaya iklan (w/ tax), biaya tanpa pajak, pajak, dan jumlah invoice beserta nominal belum dibayar.
- Grafik **Biaya iklan harian** berdasarkan tanggal issue invoice.
- Tabel **Riwayat biaya iklan** dengan pencarian nomor invoice/account, filter tanggal issue, invoice status, payment status, pengurutan, dan ekspor CSV/Excel. Bawaannya periode mengikuti tanggal invoice yang tersimpan, bukan periode topbar, agar invoice tidak tampak kosong saat periode topbar berbeda.
- Penanda kecocokan rentang: halaman menampilkan **periode invoice** dan **periode Product List**. Bila keduanya berbeda, status bertanda emas; bila Product List belum diimpor, status bertanda netral. Metrik iklan di Analitik memakai irisan kedua rentang.

#### Impor Data, Riwayat Impor, dan Kualitas Data

- **Impor Data**: kartu ringkasan (total batch, baris diproses, terakhir berhasil, impor gagal), empat kartu sumber data, dan area unggah.
- **Riwayat Impor**: kolom ID Batch, Sumber data, Nama file, Diunggah pada, Baru, Diperbarui, Ditolak, dan Status. Cari berdasarkan ID atau nama file, filter berdasarkan sumber dan status, buka rincian batch, atau hapus catatan riwayat.
- **Kualitas Data**: enam indikator (Kelengkapan data, Validitas data, Deteksi duplikat, Konsistensi skema, Pembaruan terakhir, Cakupan sumber) dan tabel masalah.

| Tingkat | Jenis masalah | Tindakan |
|---|---|---|
| Critical Error | Baris ditolak saat validasi | Periksa Order ID, tanggal, SKU, dan Quantity pada file sumber |
| Warning | Provinsi tidak diketahui | Lengkapi kolom Province pada ekspor pesanan |
| Warning | Produk tanpa HPP aktual | Isi HPP di halaman Produk |
| Info | Baris duplikat digabung | Tidak perlu tindakan |

#### Pengaturan

- **Akun saya**: ganti atau hapus foto profil (JPG, PNG, atau WebP, maksimal 5 MB), ubah nama (minimal 3 karakter) dan email, serta ganti kata sandi (kata sandi baru minimal 8 karakter). Foto dan nama langsung tampil di topbar dan daftar tim.
- **Profil bisnis**: nama bisnis, akun TikTok Shop, tagline, email bisnis, dan telepon.
- **Preferensi**: mata uang (Rupiah atau US Dollar), zona waktu (sesuai perangkat, WIB, WITA, WIT, atau UTC), pengalih Ringkasan harian, Peringatan impor, dan Pengingat HPP.
- **Keamanan akun**: status autentikasi dua faktor (hijau bila aktif, merah bila nonaktif) yang dapat diubah lewat dialog.

#### Manajemen Pengguna

- Tiga kartu: Anggota tim, Peran akses, dan Akses aman.
- Tabel anggota dengan kolom Nama, Email, Peran, Status (Aktif, Diundang, Nonaktif), dan Aksi. Tersedia pencarian serta filter peran dan status.
- **Undang anggota**: isi nama, email, peran, dan kata sandi awal (minimal 8 karakter). Email tidak boleh sama dengan akun yang sudah ada.
- Aksi per anggota: ubah, aktifkan/nonaktifkan, dan hapus. Akun pemilik terlindungi dan tidak dapat dihapus atau dinonaktifkan, begitu pula akun yang sedang dipakai.
- Matriks **Hak akses per peran** menunjukkan menu yang boleh dibuka tiap peran.

#### Topbar dan sidebar

- **Topbar**: tombol buka/ciutkan sidebar, pencarian pesanan/produk/SKU, pemilih periode, lonceng notifikasi, dan menu akun (Pengaturan akun, Kelola tim, Keluar).
- **Sidebar**: tiga grup menu (WORKSPACE dengan enam menu, DATA MANAGEMENT, dan SISTEM), kartu **Sumber data** (status data dan waktu impor terakhir), dan tombol **Panduan**.
- Tarik tepi kanan sidebar untuk mengubah lebar. Tarik melewati batas kiri untuk menciutkan ke mode ikon. Klik dua kali pada pegangan untuk mengembalikan lebar bawaan. Panah kiri dan kanan juga berfungsi dari keyboard. Di layar mobile, sidebar tampil sebagai drawer.

---

## 9. Format File yang Didukung

Aplikasi mengenali jenis file dari **nama sheet dan isi kolom**, bukan dari nama file.

| Jenis | Ciri yang dicari | Format | Kolom/sheet wajib |
|---|---|---|---|
| Semua pesanan | Sheet `OrderSKUList` (atau CSV satu sheet yang memiliki kolom `Order ID` dan `Seller SKU`) | `.xlsx`, `.csv` | `Order ID`, `Order Status`, `Seller SKU`, `Quantity`, `SKU Subtotal After Discount`, `Created Time` |
| Pendapatan | Sheet `Detail pesanan` dan `Laporan` | `.xlsx` | Sheet `Riwayat penarikan` wajib ada |
| Status pembayaran | Sheet berawalan `Pesanan yang belum` | `.xlsx` | Baris header yang diawali `Jenis transaksi` |
| Product List | Sheet `Sheet1`, header berisi `Nama`, `ID Produk`, `GMV` pada 10 baris pertama | `.xlsx` (disarankan) | Struktur baku 175 kolom `A:FS` |
| Invoice | Header berisi `Invoice No.` | `.xlsx`, `.csv` | `Invoice No.`, `Issue date`, `Invoice amount (w/o tax)` |

File Pendapatan dan Status pembayaran terdiri atas beberapa sheet, sehingga harus diunggah sebagai `.xlsx`.

### Validasi baris pesanan

Baris pada file Semua pesanan ditolak bila:

| Kondisi | Pesan penolakan |
|---|---|
| `Order ID` kosong | Order ID kosong |
| `Created Time` tidak dapat dibaca sebagai tanggal | Tanggal pesanan tidak valid |
| `Seller SKU` kosong | Seller SKU kosong |
| `Quantity` kurang dari atau sama dengan 0 | Quantity harus lebih dari 0 |

Ekspor asli TikTok Shop memiliki baris penjelasan kolom tepat di bawah header, dan baris itu dilewati otomatis. File yang sudah dibersihkan (tanpa baris penjelasan, misalnya `semuapesanan_bersih.xlsx` dengan sheet `Sheet1`) juga dikenali, dan seluruh baris datanya dibaca.

### Kunci deduplikasi

| Jenis | Kunci unik | Perilaku bila diimpor ulang |
|---|---|---|
| Semua pesanan | `Order ID` + `SKU ID` | Baris diperbarui |
| Pendapatan | `ID pesanan` + `Jenis transaksi` | Baris diperbarui |
| Riwayat penarikan | `ID referensi` | Baris diperbarui |
| Status pembayaran | Waktu pengunduhan file | Snapshot dengan waktu yang sama diganti. Snapshot baru ditambahkan ke tren. |
| Product List | Periode laporan (`A1`) | Laporan dengan periode sama diganti. Periode berbeda disimpan sebagai laporan terpisah. |

### Penamaan SKU

Kolom `Seller SKU` dipakai sebagai **SKU ID** pada katalog produk (spasi berlebih dirapikan, tulisan lain dipertahankan seperti di file). Dari SKU yang sama, aplikasi juga menentukan jenis dan motif untuk grafik dan peringkat. Format yang dikenali: kode jenis di awal, lalu nama motif, misalnya `KMJ-MARTANDA ...`.

| Kode | Jenis |
|---|---|
| `KMJ` | Kemeja |
| `HEM` | Hem |
| `KAIN` | Kain |

Motif yang dikenali: Martanda Rentesan, Parang Godongan, Sawunggaling Hong, Kusuma Lata, Patravali, Geometry Emerald, Mayura Taru, Geni Salju, Godong Geni, Kembang Lunglungan, dan Anggrek Baby Blue. Motif di luar daftar dikelompokkan sebagai **Motif Lainnya**. Daftar motif berada di `src/utils/normalizers.js` dan dapat ditambah sesuai koleksi baru.

---

## 10. Aturan Perhitungan

Seluruh rumus berada di `src/utils/metrics.js` sebagai fungsi murni agar mudah diuji dan dipindahkan ke Back-End.

| Metrik | Definisi |
|---|---|
| Pesanan terhitung | Pesanan dengan status selain `Dibatalkan` |
| Omzet | Semua (`SKU Subtotal Before Discount` − `SKU Seller Discount`), dikurangi (`SKU Subtotal Before Discount` − `SKU Platform Discount`) untuk pesanan `Dibatalkan` dan `Return/Refund` |
| Revenue | Omzet dikurangi Total Fee (biaya platform) |
| Total Fee | Jumlah komponen biaya platform dari file Status pembayaran (semua kolom biaya yang tersedia, dinamis hingga 41 komponen). Bila tidak ada, memakai `Total Biaya` dari file Pendapatan, lalu estimasi 18,7% dari nilai pesanan. |
| Unit terjual | Jumlah `Quantity` dikurangi jumlah barang retur |
| Jumlah order | Jumlah `Order ID` unik pada pesanan terhitung |
| Tingkat pembatalan | Pesanan dibatalkan dibagi seluruh pesanan |
| Revenue per pcs | Revenue dibagi unit terjual |
| Nilai rata-rata order (AOV) | Revenue dibagi jumlah order |
| HPP total | HPP per SKU dikalikan unit terjual |
| Laba kotor (GPM) | Revenue dikurangi HPP |
| Laba bersih | Laba kotor dikurangi biaya iklan dan pengeluaran toko |
| Margin kotor / bersih | Laba kotor atau laba bersih dibagi revenue |
| Cost/Product | Biaya iklan (invoice `Invoice amount (w/ tax)`) dibagi total unit terjual |
| Revenue/Product | Revenue dibagi produk berhasil terjual (tanpa batal/retur) |
| Net Profit/Product | Laba kotor dikurangi biaya iklan, dibagi produk berhasil terjual |
| ROAS (blended) | Revenue periode yang sama dibagi biaya iklan invoice. Bukan revenue yang diatribusikan platform ke iklan. |
| MER | Omzet periode yang sama dibagi biaya iklan invoice |
| ACoS | Biaya iklan dibagi revenue periode yang sama |
| CPA per order | Biaya iklan dibagi jumlah order periode yang sama |
| BEP ROAS | 1 dibagi margin kotor (ROAS minimum agar biaya iklan tidak merugikan) |
| Piutang | Estimasi jumlah penyelesaian pembayaran pada snapshot Status pembayaran |
| Net Movement | Total Earnings dikurangi Total Withdrawal (hanya transaksi berhasil) |

Prinsip tampilan:

- Indikator yang datanya belum ada tampil sebagai **"Belum tersedia"**, tidak diubah menjadi nol.
- Produk tanpa HPP membuat margin dan laba kotor belum akurat. Aplikasi memberi tanda dan mengingatkan lewat Kualitas Data.
- Pesanan yang memakai estimasi biaya platform diberi keterangan pada Laporan Keuangan.
- **Metrik iklan memakai satu periode yang sama**: biaya iklan dari tanggal issue invoice dan revenue/order/unit dari pesanan pada rentang yang identik. Karena invoice dan Product List bisa diimpor untuk rentang berbeda, Analitik memakai **irisan** kedua rentang (periode cocok) dan menampilkan peringatan bila rentangnya tidak sama persis. ROAS tidak pernah dihitung dari total GMV toko.

### 10.1 Laporan keuangan cetak

Laporan cetak disusun `buildFinancialReport()` di `src/utils/metrics.js` dan dirender oleh `src/components/reports/FinancialReport.jsx`. Seluruh angka mengikuti periode cetak yang dipilih di halaman Laporan Keuangan (bukan topbar).

| Metrik laporan | Definisi |
|---|---|
| Total Order ID | `COUNT DISTINCT(Order ID)` pada periode, satu status per Order ID |
| SKU Subtotal Before Discount | Jumlah nilai subtotal SKU sebelum diskon penjual |
| SKU Seller Discount | Jumlah diskon penjual |
| Subtotal setelah diskon penjual | Subtotal sebelum diskon − diskon penjual |
| Nilai pembatalan | Subtotal setelah diskon penjual untuk pesanan `Dibatalkan` |
| Nilai return/refund | Subtotal setelah diskon penjual untuk baris `Return/Refund` yang belum berstatus `Dibatalkan` |
| Total penjualan laporan | Subtotal setelah diskon penjual − pembatalan − return/refund |
| Komponen biaya platform | 41 komponen dari file Pendapatan, nominal bertanda, termasuk yang bernilai Rp0 |
| Revenue laporan | Total penjualan laporan + total bersih komponen biaya platform |
| HPP | HPP per SKU × unit terjual (tanpa batal/retur) |
| Laba kotor | Revenue − HPP |
| Biaya operational marketing | Total biaya iklan (invoice TikTok Ads, atau kampanye bila invoice kosong) |
| Laba bersih operasional | Laba kotor − biaya operational marketing |
| Pencairan Dana TikTok | Jumlah kolom **Jumlah Penyelesaian Pembayaran** pada file `income_*` (sheet Detail pesanan) untuk setiap **ID Pesanan/Penyesuaian** yang cocok dengan **Order ID** pada file `Semua_pesanan_*` di periode laporan |
| Piutang / pencairan | Informasi rekonsiliasi, tidak ditambahkan atau dikurangkan dari laba |

Basis persentase laporan: pembatalan, retur, setiap komponen platform, total biaya platform, revenue, total marketing, laba bersih, piutang, dan pencairan memakai **Total penjualan laporan**; HPP dan laba kotor memakai **Revenue**; bauran tiap baris iklan memakai **total biaya iklan**. Persentase dihitung dari nilai penuh lalu ditampilkan dua desimal.

---

## 11. Aturan Data Product List

Product List adalah laporan **agregat untuk satu rentang tanggal**, bukan data harian dan bukan data transaksi. Aturan berikut diterapkan pada tab Analitik pemasaran.

| Aturan | Penerapan |
|---|---|
| Satu file = satu laporan | Periode dibaca dari sel `A1` (contoh `Tanggal analisis: 01/07/2026~06/12/2026`). Satu laporan disimpan dengan ID `pl-<awal>-<akhir>`. |
| Filter berupa periode laporan | Filter memilih laporan yang pernah diimpor. Tidak ada pemilih tanggal harian dan tidak ada tren harian dari file ini. |
| Laporan tidak dijumlahkan | Dua laporan dengan periode tumpang tindih tidak digabung. |
| Struktur baku | Header baris 4, data mulai baris 5, 175 kolom `A:FS`. Bila jumlah kolom berbeda, peringatan skema ditampilkan. |
| Rekonsiliasi GMV | `D = E + H + K + R` (GMV total = LIVE penjual + video penjual + kreator + kartu produk). Baris yang selisihnya lebih dari Rp1 ditandai. |
| Store Tab terpisah | GMV Store Tab (kolom `AW`) tidak ditambahkan ke GMV utama. |
| Metrik unik dan non-unik | Impresi, klik, CTR, ATC, dan CTOR unik tidak dicampur dengan versi non-unik. |
| Persentase lebih dari 100% | Nilai sumber dipertahankan dan dicatat sebagai informasi pada pemeriksaan kualitas. |
| Rasio gabungan | CTR, ATC rate, dan CTOR pada ringkasan kanal berupa rasio tertimbang, bukan rata-rata sederhana antarproduk. |
| Nilai kosong | Tetap kosong, tidak otomatis menjadi nol. |
| `ID Produk` | Disimpan sebagai teks agar digit tidak berubah. |
| Kolom `Rentang GMV` | Label dari sumber dipertahankan apa adanya. |
| Kreator | File ini hanya memuat agregat afiliasi per produk, tanpa nama atau handle kreator individual. |
| Iklan | File ini tidak memuat pasangan biaya iklan dan pendapatan teratribusi. ROAS dihitung blended dari revenue pesanan dan invoice biaya iklan pada rentang yang sama, bukan dari file ini. |

Dokumen acuan lengkap, termasuk data dictionary 175 kolom, ada di [`docs/Product List Rules.md`](docs/Product%20List%20Rules.md).

---

## 12. Struktur Proyek

```
batik-gupala-app/
├── docs/
│   ├── API_CONTRACT.md          Kontrak API Back-End
│   ├── CHANGELOG.md             Riwayat perubahan
│   ├── NEXT_STEPS.md            Saran pengerjaan lanjutan
│   └── Product List Rules.md    Aturan dan data dictionary Product List
├── public/
│   ├── _redirects               Aturan SPA untuk Netlify/Cloudflare Pages
│   ├── favicon.png
│   ├── logo-gupala.png
│   └── robots.txt
├── scripts/
│   └── build-seed.mjs           Pembuat data contoh dari 3 file Excel (hanya untuk demo)
├── src/
│   ├── ai/
│   │   └── AiInsightCard.jsx    Kartu AI INSIGHT (titik pemasangan model AI)
│   ├── components/
│   │   ├── analytics/           Tab Analitik pemasaran
│   │   │   ├── ProductPerformanceTab.jsx
│   │   │   ├── ChannelPerformanceTab.jsx
│   │   │   ├── MarketingFunnelTab.jsx
│   │   │   ├── CreatorPerformanceTab.jsx
│   │   │   └── AdvertisingPerformanceTab.jsx
│   │   ├── AppLayout.jsx        Kerangka halaman (sidebar, topbar, konten)
│   │   ├── AppSidebar.jsx       Menu navigasi dan mode ikon
│   │   ├── AppTopbar.jsx        Pencarian, periode, notifikasi, menu akun
│   │   ├── SidebarResizer.jsx   Pegangan tarik lebar sidebar
│   │   ├── Charts.jsx           Grafik Recharts (tren, batang, donat, laba)
│   │   ├── DataTable.jsx        Tabel responsif dengan paginasi
│   │   ├── DateRangePicker.jsx  Pemilih periode dan kalender
│   │   ├── MultiFilter.jsx      Panel filter ganda (checkbox, pilihan, rentang)
│   │   ├── FilterSelect.jsx     Filter dropdown
│   │   ├── TableToolbar.jsx     Baris pencarian, filter, dan urutan
│   │   ├── FileDropzone.jsx     Area unggah file
│   │   ├── ModalDialog.jsx      Dialog modal yang aksesibel
│   │   ├── ConfirmDialog.jsx    Dialog konfirmasi aksi
│   │   ├── ToastStack.jsx       Notifikasi singkat
│   │   ├── HelpGuideModal.jsx   Panduan lima langkah
│   │   ├── NoDataGuard.jsx      Tampilan awal saat data belum ada
│   │   ├── TabbedPage.jsx       Halaman dengan header, tab, dan isi tab
│   │   ├── TabNav.jsx           Navigasi tab
│   │   ├── StatCard.jsx, SectionCard.jsx, PageHeader.jsx, DeltaBadge.jsx,
│   │   │   StatusBadge.jsx, EmptyState.jsx, FormField.jsx, Pagination.jsx,
│   │   │   Avatar.jsx, BrandLogo.jsx, Icons.jsx, LoadingIndicator.jsx,
│   │   │   DataManagementHeading.jsx, LanguageToggle.jsx
│   │   ├── reports/FinancialReport.jsx  Laporan keuangan siap cetak (A4)
│   │   └── ...
│   ├── contexts/
│   │   ├── DataContext.jsx      State data, aksi impor, dan penyimpanan lokal
│   │   ├── AuthContext.jsx      Sesi login, izin, dan menu per peran
│   │   ├── LanguageContext.jsx  Teks antarmuka, format mata uang dan zona waktu
│   │   └── UIContext.jsx        Toast dan dialog konfirmasi
│   ├── dummy/                   Data dan simulasi untuk demo (lihat bagian 16)
│   │   ├── DummyDataButton.jsx
│   │   ├── generateDummyData.js
│   │   ├── simulatedImport.js
│   │   └── seed-tiktok.json
│   ├── hooks/
│   │   ├── useFileImport.js     Alur impor file bersama
│   │   ├── usePeriodData.js     Data terfilter menurut periode terpilih
│   │   ├── useTabParam.js       Tab aktif yang tersimpan di parameter URL `?tab=`
│   │   ├── usePagination.js, useDebounce.js, useClickOutside.js,
│   │   │   useDocumentTitle.js, useInput.js, useTranslatedText.js
│   ├── pages/
│   │   ├── LoginPage.jsx
│   │   ├── OverviewPage.jsx         /
│   │   ├── TransactionsPage.jsx     /transactions
│   │   ├── AnalyticsPage.jsx        /analytics
│   │   ├── ProductsPage.jsx         /products
│   │   ├── ReportsPage.jsx          /reports   (laporan keuangan siap cetak)
│   │   ├── FundsPage.jsx            /funds     (tab Piutang, Penarikan & Settlement, Biaya Iklan)
│   │   ├── ReceivablesPage.jsx      isi tab Piutang
│   │   ├── WithdrawalsPage.jsx      isi tab Penarikan & Settlement
│   │   ├── AdvertisingPage.jsx      isi tab Biaya Iklan
│   │   ├── ImportDataPage.jsx       /data/import
│   │   ├── ImportHistoryPage.jsx    /data/history
│   │   ├── DataQualityPage.jsx      /data/quality
│   │   ├── SettingsPage.jsx         /settings
│   │   ├── UsersPage.jsx            /users
│   │   └── PageNotFound.jsx
│   ├── services/
│   │   ├── api.js               Titik sambung ke Back-End (kurs dan daftar endpoint)
│   │   └── translate.js         Klien terjemahan lewat proxy Back-End
│   ├── styles/
│   │   └── style.css            Tema Gupala (warna, token ukuran teks, responsif, cetak)
│   ├── utils/
│   │   ├── importers.js         Pembaca file ekspor dan deteksi jenis file
│   │   ├── productListParser.js Parser Product List (175 kolom)
│   │   ├── normalizers.js       Pemetaan Seller SKU ke jenis, motif, dan ukuran
│   │   ├── metrics.js           Rumus revenue, laba rugi, biaya, dan perbandingan
│   │   ├── marketing.js         Agregasi Product List, kanal, funnel, atribusi, dan metrik iklan
│   │   ├── receivablesCalculator.js   Perhitungan piutang dan aging
│   │   ├── withdrawalCalculator.js    Perhitungan Earnings dan Withdrawal
│   │   ├── dateRange.js         Preset periode
│   │   ├── format.js            Format Rupiah, angka, tanggal, dan zona waktu
│   │   ├── export.js            Ekspor CSV dan Excel
│   │   ├── constants.js         Peran, menu, izin, kategori, dan kunci penyimpanan
│   │   ├── local-data.js        Baca dan tulis localStorage
│   │   ├── activity.js          Warna bullet aktivitas
│   │   ├── avatar.js            Pengolahan foto profil
│   │   └── translations.js      Kamus teks antarmuka
│   ├── App.jsx                  Definisi rute
│   └── index.jsx                Titik masuk aplikasi dan provider
├── .gitignore
├── .prettierignore
├── .prettierrc.json
├── eslint.config.js
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md
```

---

## 13. Arsitektur dan Penyimpanan Data

### Alur data

```
File ekspor TikTok Shop (.xlsx / .csv)
        |
        v
utils/importers.js        deteksi jenis file, validasi kolom dan baris
        |
        v
contexts/DataContext.jsx  gabung data, deduplikasi, catat riwayat dan aktivitas
        |
        v
localStorage (browser)    penyimpanan di perangkat pengguna
        |
        v
utils/metrics.js, marketing.js, receivablesCalculator.js, withdrawalCalculator.js
        |
        v
Halaman (dashboard, tabel, grafik)  ->  utils/export.js (CSV, Excel, cetak PDF)
```

### Provider

`index.jsx` membungkus aplikasi dengan `BrowserRouter`, lalu `DataProvider`, `AuthProvider`, `LanguageProvider`, dan `UIProvider`. Halaman mengakses data lewat hook `useData()`, `useAuth()`, `useLanguage()`, dan `useUI()`.

### Penyimpanan di browser

Data disimpan di `localStorage` pada browser yang dipakai, sehingga **tidak otomatis tersedia di perangkat lain**.

| Kunci | Isi |
|---|---|
| `gupala-hub-v2` | Data bisnis (pesanan, pendapatan, piutang, penarikan, Product List, produk, pengeluaran), pengguna, profil bisnis, preferensi, riwayat impor, dan aktivitas |
| `gupala-hub-session` | Sesi login |
| `gupala-hub-sidebar` | Status sidebar (terbuka atau diciutkan) |
| `gupala-hub-sidebar-width` | Lebar sidebar |

Untuk mengosongkan seluruh data, hapus data situs dari browser: buka DevTools (`F12`), tab **Application**, bagian **Local Storage**, lalu hapus kunci di atas.

### Performa

- Setiap halaman dimuat saat dibutuhkan (`React.lazy`).
- Hasil build dipecah menjadi potongan `vendor` (React dan router), `charts` (Recharts), dan `xlsx`.
- Pencarian memakai debounce agar tabel tetap ringan saat mengetik.
- Seluruh ukuran teks memakai `rem` dan `clamp()` (variabel `--fs-*` di `style.css`). Pada lebar 768 sampai 1599 px, skala dasar dikecilkan menjadi 93,75% agar tampilan laptop 13 inci tetap lega.

### Aksesibilitas

Kolom formulir memiliki `id`, `name`, dan label. Tabel memiliki `caption`. Area gulir tabel dapat difokus dengan keyboard. Hasil impor diumumkan lewat `aria-live`. Tombol ikon memiliki `aria-label`.

---

## 14. Hak Akses (RBAC)

Pembatasan menu dan aksi diatur di `src/utils/constants.js`:

- `ROLES` dan `ROLE_DESCRIPTIONS`: daftar peran dan deskripsinya.
- `NAV_ITEMS`: tiap menu memiliki daftar `roles` yang boleh melihatnya.
- `PERMISSIONS`: izin aksi per peran.

Peran yang aktif saat ini adalah **Executive**, yang dapat mengakses seluruh menu dan aksi.

| Izin | Fungsi |
|---|---|
| `data.import` | Mengimpor file |
| `data.clear` | Mengosongkan data |
| `order.delete` | Menghapus pesanan |
| `product.edit` | Mengubah produk |
| `product.hpp` | Mengisi HPP |
| `campaign.edit` | Mengelola kampanye iklan |
| `expense.edit` | Mengelola pengeluaran |
| `business.edit` | Mengubah profil bisnis |
| `finance.view` | Melihat nominal keuangan (bila tidak diizinkan, nominal tampil "Terbatas") |
| `users.manage` | Mengelola pengguna |

Menambah peran baru:

```js
export const ROLES = {
  EXECUTIVE: 'Executive',
  STAFF: 'Staff',
};

export const ROLE_DESCRIPTIONS = {
  Executive: 'Mengelola seluruh menu, data bisnis, dan anggota tim.',
  Staff: 'Melihat data operasional tanpa nominal keuangan.',
};
```

Lalu tambahkan nama peran pada array `roles` di `NAV_ITEMS` dan pada izin di `PERMISSIONS`. Pembatasan di Front-End hanya mengatur tampilan. Validasi akhir hak akses harus dilakukan Back-End.

---

## 15. Integrasi dengan Back-End

Versi ini berjalan penuh di browser. Untuk penyimpanan permanen dan autentikasi di server, hubungkan dengan repositori `batik-gupala-api` (Express.js dan PostgreSQL).

| Hal | Keterangan |
|---|---|
| Kontrak API | Seluruh endpoint, format respons, kode status, dan aturan validasi ada di [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md). Prefix endpoint: `/api/v1`. |
| Format respons | Sukses: `{ "status": "success", "data": ... }`. Gagal: `{ "status": "fail", "message": "...", "errors": [...] }`. |
| Autentikasi | Header `Authorization: Bearer <token>`. |
| Titik penggantian | Fungsi akses data berada di `src/services/api.js` dan aksi pada `src/contexts/DataContext.jsx`. Ganti isi fungsi dengan pemanggilan HTTP tanpa mengubah halaman. |
| Alamat Back-End | Atur lewat `VITE_API_URL` (lihat [bagian 6](#variabel-lingkungan-opsional)). |
| Impor file | Saat ini parser berjalan di client (`utils/importers.js`). Dengan Back-End, file dikirim ke `POST /api/v1/imports` (multipart). Hook `useFileImport` hanya menjadi pembungkus alur unggah. |
| Insight AI | Kartu AI INSIGHT saat ini menampilkan kalimat berbasis aturan dari angka dashboard. Model AI dipasang lewat `src/ai/AiInsightCard.jsx` dan endpoint insights Back-End. Angka tetap dihitung dari data dashboard, bukan oleh model. |
| Kurs dan terjemahan | `GET /api/v1/exchange-rate` untuk kurs USD. `src/services/translate.js` dan hook `useTranslatedText` siap dipakai untuk teks dinamis lewat proxy terjemahan Back-End, agar kunci API tidak berada di Front-End. |

Back-End juga perlu mengaktifkan CORS untuk alamat Front-End yang dipakai.

---

## 16. Mode Demo dan Persiapan Produksi

Agar seluruh fitur dapat dicoba tanpa file asli, repositori menyertakan data contoh di folder `src/dummy/`.

### Isi mode demo

| Komponen | Fungsi |
|---|---|
| Tombol **Muat Data Dummy** | Muncul di halaman kosong dan di Impor Data. Memuat 1.394 baris pesanan (dari `semuapesanan_bersih.xlsx`, 141 SKU), 1.177 transaksi pendapatan, 63 riwayat penarikan, dan 176 baris status pembayaran dari ekspor TikTok Shop @batikgupala periode 1 Oktober sampai 20 November 2026. Data tanpa identitas pembeli. |
| Data simulasi | HPP untuk 141 SKU, 6 kampanye iklan, dan 11 pengeluaran dibuat otomatis agar HPP, ROAS, dan laba bersih dapat diperagakan. Nilai ini diberi tanda **Simulasi**. |
| Impor simulasi | Bila `SIMULATION_ENABLED = true` di `src/dummy/simulatedImport.js`, file `.csv` atau `.xlsx` apa pun yang gagal dibaca tetap diterima sebagai catatan simulasi (hanya riwayat dan aktivitas yang berubah, data transaksi tidak). Nama file berisi `gagal` menghasilkan status Gagal, `sebagian` menghasilkan status Sebagian, dan lainnya Selesai. |
| Akun demo | Kotak akun demo di halaman login dan akun awal `executive@gupala.id`. |

Membuat ulang data contoh dari file Excel sendiri:

```bash
node scripts/build-seed.mjs <folder-berisi-xlsx>
```

Folder harus memuat tiga file yang namanya mengandung `semua_pesanan`, `pendapatan`, dan `status`.

### Checklist sebelum dipakai dengan data asli

Semua bagian yang terkait demo diberi penanda `DUMMY-DATA` di kode. Cari penanda itu dengan fitur pencarian editor.

1. Hapus folder `src/dummy/`.
2. Hapus pemakaian modul demo:
   - `src/components/NoDataGuard.jsx`: impor dan tombol `DummyDataButton`.
   - `src/pages/ImportDataPage.jsx`: impor dan tombol `DummyDataButton`.
   - `src/pages/LoginPage.jsx`: daftar `demoAccounts` dan blok **Akun demo**.
   - `src/contexts/DataContext.jsx`: impor `applySimulatedImport` dan percabangan `result.kind === 'simulated'`.
   - `src/hooks/useFileImport.js`: impor `SIMULATION_ENABLED`, `simulateImportFile`, dan percabangan simulasi pada blok `catch`.
3. Ganti `initialUsers` di `src/contexts/DataContext.jsx` dengan autentikasi Back-End (kata sandi di-hash dan sesi memakai token).
4. Hapus `scripts/build-seed.mjs` dan skrip `build:seed` di `package.json` bila tidak dipakai.
5. Jalankan `npm run lint` dan `npm run build`, lalu uji impor dengan file asli.

Cara cepat sementara: ubah `SIMULATION_ENABLED` menjadi `false`. Dengan nilai ini, file yang tidak sesuai format langsung ditolak beserta alasannya.

> Berkas `seed-tiktok.json` (sekitar 1 MB) ikut terbawa ke hasil build selama folder `src/dummy/` masih ada. Menghapusnya memperkecil ukuran aplikasi.

---

## 17. Deployment

Hasil `npm run build` adalah situs statis di folder `dist/`. Aplikasi dapat dihosting di layanan statis mana pun.

### Netlify atau Cloudflare Pages

| Pengaturan | Nilai |
|---|---|
| Build command | `npm run build` |
| Publish / output directory | `dist` |
| Variabel lingkungan | `NODE_VERSION=22`, dan `VITE_API_URL` bila Back-End dipakai |

Berkas `public/_redirects` berisi `/*  /index.html  200` sehingga membuka rute langsung seperti `/analytics` tidak menghasilkan 404. Aktifkan kompresi gzip atau brotli dan cache panjang untuk `/assets/*` (nama berkas sudah memuat hash).

### VPS dengan Docker dan Nginx

Contoh berikut dapat disimpan sebagai `Dockerfile` dan `nginx.conf` di folder utama.

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

```nginx
server {
  listen 80;
  root /usr/share/nginx/html;
  index index.html;

  location / {
    try_files $uri /index.html;
  }

  location /assets/ {
    expires 1y;
    add_header Cache-Control "public, immutable";
  }
}
```

Bangun dan jalankan:

```bash
docker build -t batik-gupala-app .
docker run -d -p 8080:80 --name batik-gupala-app batik-gupala-app
```

Aplikasi dapat dibuka di `http://localhost:8080`. Gunakan HTTPS (misalnya lewat reverse proxy atau Certbot) untuk lingkungan staging dan produksi.

---

## 18. Kualitas Kode dan Konvensi

Jalankan sebelum membuat commit:

```bash
npm run format
npm run lint
npm run build
```

Aturan ESLint pada `eslint.config.js`:

| Aturan | Isi |
|---|---|
| `curly` | Blok kurung kurawal selalu dipakai pada `if`, `for`, dan sejenisnya |
| `semi` | Titik koma wajib |
| `prefer-const` | Gunakan `const` bila nilai tidak berubah |
| `no-inline-comments` | Komentar tidak diletakkan di baris yang sama dengan kode |
| `camelcase` | Penamaan variabel `camelCase` |
| `no-multi-assign` | Tidak ada penugasan berantai |
| `no-unused-vars` | Peringatan untuk variabel tidak terpakai (awali dengan `_` bila sengaja) |

Konvensi lain:

- Komponen React berupa fungsi dengan nama `PascalCase`, hook diawali `use`.
- Teks antarmuka ditulis dalam bahasa Indonesia dan dibungkus fungsi `t()` agar konsisten dengan kamus di `utils/translations.js`.
- Gunakan kelas Bootstrap lebih dulu. CSS kustom hanya untuk kebutuhan yang tidak tertutup Bootstrap.
- Ukuran teks memakai variabel `--fs-*`, bukan nilai piksel langsung.
- Perhitungan angka ditaruh di `src/utils/` sebagai fungsi murni, bukan di dalam komponen.
- Jangan menyimpan token, kata sandi asli, atau data pelanggan di repositori. File data UMKM tidak boleh di-commit.
- Berkas `.gitignore` sudah menyertakan `node_modules/`, `dist/`, dan `.env` agar dependensi, hasil build, dan konfigurasi lokal tidak ikut ter-commit.
- Aturan Prettier ada di `.prettierrc.json`: tanda kutip tunggal, lebar baris 90 karakter, koma di akhir, dan akhir baris LF.

---

## 19. Pemecahan Masalah

| Masalah | Penyebab dan solusi |
|---|---|
| `npm ci` gagal dengan pesan lock file tidak sinkron | Terjadi bila `package.json` diubah tanpa memperbarui lock file. Jalankan `npm install` untuk menyinkronkannya. |
| Vite atau npm menampilkan error versi Node | Perbarui Node.js ke 20.19+ atau 22.12+ (`node -v` untuk memeriksa). |
| Windows PowerShell menolak menjalankan `npm` (execution policy) | Gunakan Command Prompt, atau jalankan `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` di PowerShell. |
| macOS menampilkan `EACCES` saat `npm install` | Jangan memakai `sudo`. Pasang Node.js lewat Homebrew atau nvm. |
| Port `5173` sedang dipakai | Jalankan `npm run dev -- --port 5174`. |
| Halaman putih atau data aneh setelah memperbarui kode | Hapus data situs (`localStorage`) di DevTools, lalu muat ulang. |
| "Struktur file tidak dikenali" saat impor | Pastikan file adalah ekspor asli TikTok Shop dan nama sheet tidak diubah. File Pendapatan dan Status pembayaran harus `.xlsx`. |
| "Kolom wajib tidak ditemukan" | File pesanan tidak memuat kolom wajib (lihat [bagian 9](#9-format-file-yang-didukung)). Ekspor ulang dari Seller Center. |
| Banyak baris ditolak | Periksa Order ID, tanggal, Seller SKU, dan Quantity pada baris yang disebut di Riwayat Impor dan Kualitas Data. |
| Impor selalu "berhasil" walau file salah | Mode impor simulasi masih aktif. Setel `SIMULATION_ENABLED = false` (lihat [bagian 16](#16-mode-demo-dan-persiapan-produksi)). |
| Margin atau laba kotor "Belum tersedia" | HPP produk belum diisi. Lengkapi di menu **Produk**. |
| Biaya platform ditandai estimasi | File Pendapatan untuk pesanan tersebut belum diimpor. |
| ROAS tampil "belum tersedia" | Data biaya iklan tidak ada pada file ekspor. Ini perilaku yang disengaja. |
| Angka berbeda dengan Seller Center | Periksa periode yang dipilih, status Dibatalkan yang dikeluarkan, serta retur yang dikurangkan. Revenue dihitung setelah diskon dan retur (lihat [bagian 10](#10-aturan-perhitungan)). |
| Data hilang di perangkat lain | Data tersimpan per browser. Impor ulang file di perangkat tersebut, atau gunakan Back-End untuk penyimpanan terpusat. |
| Membuka `/analytics` langsung menghasilkan 404 di hosting | Pastikan aturan SPA aktif (`_redirects` atau `try_files` di Nginx). |
| Tidak bisa masuk | Periksa email dan kata sandi. Akun berstatus Nonaktif ditolak. Hubungi Executive untuk mengatur ulang kata sandi. |

---

## 20. Batasan yang Perlu Diketahui

- **Penyimpanan lokal.** Data berada di `localStorage` (kapasitas umumnya sekitar 5 MB per situs). Volume data yang sangat besar dapat melebihi batas ini. Untuk data besar atau dipakai bersama, gunakan penyimpanan di Back-End.
- **Autentikasi di browser.** Pada versi ini daftar pengguna dan kata sandi tersimpan di browser untuk keperluan prototipe. Jangan memakai kata sandi asli atau data sensitif. Autentikasi sesungguhnya (hash kata sandi dan token) disediakan Back-End.
- **Autentikasi dua faktor.** Tombolnya hanya mengubah status tampilan. Penyedia 2FA (kode QR dan kode cadangan) dikerjakan Back-End.
- **Ringkasan harian.** Pengalih Ringkasan harian menyimpan preferensi saja. Pengiriman ringkasan membutuhkan Back-End.
- **Mata uang USD.** Konversi memakai kurs dari Back-End bila tersedia, atau kurs cadangan bila tidak.
- **Kampanye iklan.** Data biaya iklan tidak tersedia dari ekspor TikTok Shop, sehingga biaya iklan pada laba rugi bernilai nol kecuali ada data kampanye, dan ROAS tampil "belum tersedia".
- **Creator Handle.** Atribusi per kreator membutuhkan kolom handle pada data pesanan. Jika kolom tidak dipetakan dari ekspor, tab menampilkan keterangan belum tersedia.
- **Zona waktu.** Pengaturan zona waktu memengaruhi tampilan tanggal dan jam. Tanggal pesanan berbentuk tanggal saja sehingga pengelompokan harian tidak bergeser.
- **Bahasa.** Antarmuka tersedia dalam bahasa Indonesia.
- **Prototipe.** Hasil capstone ini ditujukan untuk demonstrasi dan validasi bersama UMKM, bukan untuk operasional produksi tanpa pengamanan tambahan.

---

## 21. Tim dan Kredit

**Program:** Asah 2026, led by Dicoding, supported by GoTo
**ID tim capstone:** `a26-cs152`
**Mitra UMKM:** Batik Gupala (bidang fashion)
**Use case:** Otomatisasi Pelaporan Operasional Bisnis dan Analisis Performa Marketing Gupala Batik

| Nama | Learning path |
|---|---|
| Rayhan Abdul Fikri | Next-Gen AI Engineer |
| Muhammad Nadi | Next-Gen AI Engineer |
| Liza Arianti | Data Science Specialist |
| Chiqa Maharani | AI Full-Stack Developer |
| Eko Widodo | AI Full-Stack Developer |
| Muhammad Assya Dili | AI Full-Stack Developer |

Dokumentasi pendukung:

- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md): kontrak API Back-End.
- [`docs/Product List Rules.md`](docs/Product%20List%20Rules.md): aturan dan data dictionary file Product List.
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md): riwayat perubahan aplikasi.
- [`docs/NEXT_STEPS.md`](docs/NEXT_STEPS.md): saran pengerjaan lanjutan.

© 2026 Batik Gupala. All Rights Reserved.
