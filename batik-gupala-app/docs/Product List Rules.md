# GUPALA BUSINESS HUB
## Aturan Penggunaan & Data Dictionary — Product List TikTok Shop

> Dokumen acuan untuk analisis, import, penyimpanan, filter report, dan visualisasi workbook Product List. Ditujukan untuk tim data dan coding agent.

**Workbook yang diperiksa:** `product_list_20260701(8).xlsx`  
**Sheet:** `Sheet1`  
**Struktur aktual:** 175 kolom (`A:FS`), range `A1:FS136`, 132 baris produk pada row 5–136.  
**Reporting period aktual A1:** `Tanggal analisis: 01/07/2026~06/12/2026` (1 Juli 2026–6 Desember 2026).

---

## 1. Tujuan dan ruang lingkup

Product List adalah laporan performa produk TikTok Shop yang bersifat **agregat untuk satu rentang tanggal laporan**. Satu workbook mewakili satu report/time horizon. Data per produk tidak menyediakan deret waktu harian.

Gunakan sumber ini terutama untuk:
- Product Performance: ranking GMV, pesanan, SKU orders, unit terjual, estimasi pembeli, dan AOV.
- Channel Performance: atribusi agregat Seller LIVE, Seller Video, Afiliasi/Creator, dan Kartu Produk.
- Marketing Funnel: impresi, klik, CTR, ATC, ATC rate, dan CTOR; pisahkan metrik unik dan non-unik.
- Creator Performance: agregat performa afiliasi pada tingkat produk, bukan profil kreator individual.
- Store Tab: analisis terpisah untuk lalu lintas dan GMV dari tab Toko.
- Refund: konteks pengembalian dana pada tingkat produk.

Product List bukan sumber transaksi mentah per Order ID, bukan sumber timeseries harian, dan tidak menyediakan pasangan data yang cukup untuk menghitung ROAS iklan secara lengkap.

## 2. Struktur workbook aktual

| Elemen | Struktur aktual | Fungsi |
|---|---|---|
| Sheet | `Sheet1` | Satu sheet Product List |
| A1 | `Tanggal analisis: 01/07/2026~06/12/2026` | Metadata rentang report |
| Row 3 | Group labels | Pengelompokan kolom |
| Row 4 | Header | Nama kolom resmi |
| Row 5–136 | 132 baris produk | Satu baris per produk dalam report ini |
| A:FS | 175 kolom | Identitas, GMV, funnel, refund, kanal, creator, dan kartu produk |

### Group labels pada row 3

| Rentang | Label | Peran |
|---|---|---|
| A:C | Tidak ada group label | Identitas produk dan klasifikasi/rentang GMV |
| D:AX | `Semua` | Ringkasan produk, GMV total, funnel umum, refund, dan Store Tab |
| AY:BW | `LIVE penjual` | Atribusi dan funnel LIVE penjual |
| BX:CV | `Video penjual` | Atribusi dan funnel video penjual |
| CW:EU | `Afiliasi` | Agregat affiliate/creator, termasuk detail LIVE dan video |
| EV:FS | `Kartu produk penjual` | Atribusi dan funnel kartu produk |

---

## 3. Aturan filter report dan time horizon

**Filter tetap tersedia. Filter waktu Product List memilih periode report yang diimpor (report/time horizon), bukan tanggal harian custom.**

### 3.1 Cara kerja filter
1. Saat upload, baca otomatis periode laporan dari A1, misalnya `Tanggal analisis: 01/11/2026~03/11/2026`.
2. Parse tanggal awal dan akhir menjadi metadata report: `report_start_date`, `report_end_date`, dan `report_period_label`.
3. Simpan seluruh baris produk dari workbook sebagai satu report/snapshot yang terikat ke satu identitas import (`report_id` atau `import_batch_id`).
4. Filter UI menampilkan periode report yang memang pernah diimpor, misalnya `01–03 November 2026`.
5. Saat periode dipilih, tampilkan seluruh metrik agregat produk dari report tersebut secara utuh.
6. Filter lain seperti pencarian Nama Produk, ID Produk, sorting ranking, dan pilihan tab/channel tetap dapat dipakai pada report terpilih.

### 3.2 Contoh perilaku

| Skenario import | Pilihan filter | Hasil saat dipilih |
|---|---|---|
| A1 = `01/11/2026~03/11/2026` | `01–03 November 2026` | Seluruh data agregat untuk report 1–3 November |
| A1 = `04/11/2026~07/11/2026` | `04–07 November 2026` | Seluruh data agregat untuk report 4–7 November |
| A1 = `01/07/2026~06/12/2026` | `01 Juli–06 Desember 2026` | Seluruh data agregat report 1 Juli–6 Desember |

### 3.3 Bukan filter harian
- Jangan membuat date picker untuk memilih 1 November saja, 2 November saja, dan seterusnya.
- Jangan memecah satu report 1–3 November menjadi tiga record harian.
- Jangan membagi GMV, pesanan, impresi, klik, atau metrik agregat ke tanggal individual.
- Jangan membuat tren harian dari workbook ini.
- Jangan menganggap nilai agregat berlaku sama untuk setiap hari dalam rentang.
- Jangan menentukan periode dari nama file jika A1 menyediakan tanggal laporan.

### 3.4 Jika ada beberapa report
- Setiap import disimpan sebagai snapshot/report tersendiri dengan periode dan identitas import masing-masing.
- Filter periode memilih satu report/horizon. Jangan menjumlahkan dua report yang periodenya overlap.
- Jika periode yang sama diimpor ulang, perlakukan sebagai re-import/version atau duplikasi sesuai kebijakan import yang disepakati; jangan otomatis menjumlahkan datanya.
- Simpan `imported_at` terpisah dari `report_start_date` dan `report_end_date`.
- Jika hanya ada satu report, filter tetap menampilkan satu pilihan periode yang tersedia.

### 3.5 Metadata report yang perlu dipertahankan

| Field logis | Fungsi |
|---|---|
| `report_id` / `import_batch_id` | Identitas satu report hasil import |
| `source_file_name` | Nama file sumber |
| `report_start_date` | Tanggal awal dari A1 |
| `report_end_date` | Tanggal akhir dari A1 |
| `report_period_label` | Label dropdown, misalnya `01–03 November 2026` |
| `imported_at` | Waktu import ke aplikasi |
| `row_count` | Jumlah baris produk yang diimpor |
| `sheet_name` | Nama sheet sumber (`Sheet1`) |

Ini adalah kebutuhan metadata secara logis. Implementasi database/API tetap mengikuti tahap integrasi data yang disetujui; jangan mengubah backend pada tahap frontend-only.

---

## 4. Aturan import dan pembacaan workbook

1. Kenali file sebagai sumber `Product List`.
2. Harapkan satu sheet `Sheet1`.
3. Ambil report period dari A1.
4. Ambil group labels dari row 3 dan header resmi dari row 4.
5. Mulai membaca data produk dari row 5.
6. Jumlah baris dibaca dinamis. File yang diperiksa memiliki 132 baris produk pada row 5–136; jangan hardcode jumlah ini.
7. Validasi struktur 175 kolom `A:FS` dan nama header. Jika berubah, tampilkan warning/schema mismatch; jangan diam-diam menggeser mapping.
8. Pertahankan nama kolom asli. Alias label UI boleh ditambahkan tanpa mengganti nama sumber.
9. Simpan `ID Produk` sebagai teks agar digit tidak berubah atau tampil dalam notasi ilmiah.
10. Nilai kosong tetap null/tidak tersedia; jangan otomatis diubah menjadi nol.
11. Pertahankan angka persentase dari sumber, termasuk nilai di atas 100%.
12. Contoh pada data dictionary berasal dari row 5 dan hanya menjelaskan format data, bukan nilai default aplikasi.

---

## 5. Aturan bisnis dan interpretasi metrik

### 5.1 Rekonsiliasi GMV utama

Untuk setiap produk, aturan rekonsiliasi GMV utama adalah:

`D = E + H + K + R`

- D = GMV total.
- E = GMV dari LIVE penjual.
- H = GMV dari video penjual.
- K = GMV dari kreator.
- R = GMV kartu produk penjual.

Komponen E/H/K/R menjelaskan bagian dari D. Jangan menjumlahkan D dengan komponennya untuk membuat total baru.

### 5.2 Store Tab harus terpisah
- AQ:AX adalah performa tab Toko.
- AW adalah GMV tab Toko.
- Jangan menambahkan AW ke D atau ke empat komponen GMV utama.

### 5.3 Grain data
- Satu baris report mewakili satu produk, bukan transaksi atau Order ID.
- S (Pesanan) adalah jumlah pesanan untuk produk sesuai definisi laporan.
- T (Pesanan SKU) adalah jumlah pesanan pada grain SKU.
- U (Produk terjual) adalah jumlah unit, bukan jumlah order.
- Jangan menjumlahkan S lintas produk lalu menyebutnya jumlah Order ID marketplace unik; satu order dapat memuat beberapa produk.
- Jangan menjumlahkan estimasi pembeli lintas produk sebagai pembeli marketplace unik.

### 5.4 Rentang GMV — kolom C
- Perlakukan C sebagai label/klasifikasi dari sumber, bukan angka GMV dan bukan nilai yang dihitung ulang oleh aplikasi.
- Pada file aktual terdapat baris dengan label seperti `GMV & produk terjual = 0` meskipun D (GMV) bernilai positif. Hal ini dapat terkait refund atau kriteria klasifikasi TikTok Shop.
- Jangan otomatis menganggap kasus tersebut sebagai error. Pertahankan label C dan angka D sesuai sumber.

### 5.5 Funnel, CTR, ATC, dan CTOR
- X:AC adalah metrik umum non-unik; AD:AI adalah metrik umum unik.
- Grup kanal memiliki metrik funnel sendiri; pisahkan subkolom unik dan non-unik.
- Jangan mencampur impresi dengan impresi unik, klik dengan klik unik, ATC dengan pembeli unik yang ATC, atau CTOR dengan CTOR unik.
- Pada data aktual, beberapa persentase di Video penjual melebihi 100% (contoh 300%). Pertahankan nilai sumber; jangan membatasi ke 100%, menganggapnya invalid otomatis, atau menghitung ulang dengan denominator buatan.
- Gunakan definisi rasio bawaan TikTok Shop. Jangan membuat denominator baru tanpa definisi yang tervalidasi.

### 5.6 Creator/Afiliasi
- CW:EU berisi agregat afiliasi/creator per produk.
- Product List ini tidak memiliki nama atau handle kreator individual.
- DX:EI berisi detail metrik LIVE kreator dan EJ:EU detail metrik video kreator, bukan daftar identitas kreator.
- Gunakan Creator Handle individual dari Semua Pesanan hanya jika field tersebut tersedia dan sudah dipetakan oleh sumber transaksi.
- Jangan mengarang GMV individual kreator dari agregat per produk.

### 5.7 Advertising dan ROAS
- Product List tidak menyediakan pasangan Advertising Spend dan Advertising-attributed Revenue yang cukup untuk menghitung ROAS.
- Jangan memakai total GMV D sebagai attributed advertising revenue.
- Jangan menganggap biaya iklan kosong sebagai nol.
- Jika data tidak tersedia, tampilkan status unavailable dan jelaskan bahwa ROAS belum dapat dihitung.

### 5.8 Agregasi
- Jangan menjumlahkan metrik parent dan komponennya.
- Jangan menjumlahkan unique buyers atau unique orders lintas produk tanpa deduplikasi lintas produk yang valid.
- Jangan menghitung rata-rata sederhana CTR/CTOR/ATC rate antarproduk untuk membuat total report. Gunakan metrik agregat sumber bila tersedia; jika tidak, tampilkan per produk atau nyatakan agregat tidak tersedia.
- Jangan menjumlahkan nominal dari perspektif berbeda (GMV, GMV dengan pajak, GMV subsidi, GMV Store Tab) tanpa aturan rekonsiliasi yang eksplisit.

---

## 6. Pemetaan kolom ke 5 tab Marketing Analytics

| Tab | Kolom utama | Fungsi |
|---|---|---|
| Product Performance | A:C, D, S:W, AJ:AP | Identitas/klasifikasi produk, GMV, order, SKU order, unit, pembeli estimasi, AOV, dan refund |
| Channel Performance | E:R, AY:BW, BX:CV, CW:EU, EV:FS, AQ:AX | Perbandingan empat grup kanal; Store Tab ditampilkan terpisah |
| Marketing Funnel | X:AI, BL:BW, CK:CV, DL:DW, FH:FS, DX:EU bila diperlukan | Funnel non-unik dan unik per grup |
| Creator Performance | CW:EU, DX:EI, EJ:EU | Agregat creator/affiliate per produk; tidak menyediakan identitas kreator individual |
| Advertising Performance | Tidak ada pasangan metrik lengkap di Product List | Unavailable kecuali sumber lain menyediakan biaya dan revenue iklan teratribusi yang tervalidasi |

Semua Pesanan dapat melengkapi analisis atribusi transaksi/order dan Creator Handle per transaksi. Jangan mencampur grain dan definisi dua sumber tanpa penjelasan.

---

## 7. Data Dictionary lengkap — 175 kolom

Contoh nilai diambil dari row 5 pada file aktual. Nilai ini hanya menunjukkan format data, bukan angka default aplikasi.

| Kolom | Grup sumber | Header asli | Tipe data tampilan | Fungsi / makna | Contoh row 5 |
|---|---|---|---|---|---|
| A | Identitas & klasifikasi | Nama | Teks | Nama produk pada marketplace; identitas utama untuk dibaca pengguna dan pencarian produk. | MARTANDA KEMBANG RENTESAN - BATIK BUTTER YELLOW… |
| B | Identitas & klasifikasi | ID Produk | Identifier (teks) | ID produk marketplace; identifier produk. Simpan sebagai teks agar digit tidak berubah atau kehilangan presisi. | 1733863883140532044 |
| C | Identitas & klasifikasi | Rentang GMV | Kategori/label | Label klasifikasi/rentang performa yang disediakan TikTok Shop. Ini label sumber, bukan angka GMV dan bukan pengganti nilai pada kolom D. | GMV ≥3.500 atau produk terjual ≥100 |
| D | Semua | GMV | Nominal uang (Rp) | Total GMV produk untuk report period yang tercantum di A1. | Rp466.671.698 |
| E | Semua | GMV dari LIVE penjual | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV dari LIVE penjual. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp46.777.462 |
| F | Semua | GMV LIVE penjual | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV LIVE penjual. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp31.107.229 |
| G | Semua | GMV tidak langsung dari LIVE penjual | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp15.670.233 |
| H | Semua | GMV dari video penjual | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV dari video penjual. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp11.419.025 |
| I | Semua | GMV video penjual | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV video penjual. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp5.347.514 |
| J | Semua | GMV tidak langsung dari video penjual | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp6.071.511 |
| K | Semua | GMV dari kreator | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV dari kreator. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp338.502.767 |
| L | Semua | GMV dari LIVE kreator | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV dari LIVE kreator. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp396.025 |
| M | Semua | GMV LIVE afiliasi | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV LIVE afiliasi. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp272.098 |
| N | Semua | GMV tidak langsung dari LIVE kreator | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp123.927 |
| O | Semua | GMV dari video afiliasi | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV dari video afiliasi. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp242.616.771 |
| P | Semua | GMV video Afiliasi | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV video Afiliasi. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp152.094.504 |
| Q | Semua | GMV tidak langsung dari video kreator | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp90.522.267 |
| R | Semua | GMV kartu produk penjual | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV kartu produk penjual. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp69.972.444 |
| S | Semua | Pesanan | Jumlah / hitungan | Jumlah pesanan yang diatribusikan ke produk menurut definisi laporan. Bukan jaminan jumlah order marketplace unik jika dijumlahkan lintas produk. | 2295 |
| T | Semua | Pesanan SKU | Jumlah / hitungan | Jumlah pesanan pada grain SKU. Berbeda dari jumlah Order ID unik. | 2909 |
| U | Semua | Produk terjual | Jumlah / hitungan | Jumlah unit produk terjual selama report period menurut definisi sumber. | 3717 |
| V | Semua | Est. pembeli | Jumlah / hitungan | Estimasi jumlah pembeli menurut pelaporan TikTok Shop; bukan identitas pelanggan. | 2112 |
| W | Semua | AOV (pesanan SKU) | Nominal uang (Rp) | Average Order Value yang dihitung/dilaporkan pada grain pesanan SKU oleh sumber. | Rp160.423 |
| X | Semua | Impresi produk | Jumlah / hitungan | Jumlah impresi/tayangan produk non-unik menurut definisi sumber. | 1819008 |
| Y | Semua | Klik produk | Jumlah / hitungan | Jumlah klik produk non-unik menurut definisi sumber. | 92717 |
| Z | Semua | CTR | Persentase | Click-through rate dari impresi ke klik berdasarkan definisi TikTok Shop. Tampilkan nilai sumber; jangan hitung ulang dengan denominator berbeda. | 5.10% |
| AA | Semua | Jumlah tambahkan ke keranjang | Jumlah / hitungan | Jumlah aktivitas tambah ke keranjang non-unik menurut definisi sumber. | 11264 |
| AB | Semua | Persentase tambahkan ke keranjang | Persentase | Persentase ATC non-unik sebagaimana dihitung TikTok Shop. | 12.15% |
| AC | Semua | CTOR (pesanan SKU) | Persentase | Click-to-order rate pada grain pesanan SKU sebagaimana dihitung TikTok Shop. | 3.14% |
| AD | Semua | Impresi produk unik | Jumlah / hitungan | Jumlah impresi unik menurut definisi TikTok Shop. | 824112 |
| AE | Semua | Klik unik | Jumlah / hitungan | Jumlah klik unik menurut definisi TikTok Shop. | 57675 |
| AF | Semua | CTR unik | Persentase | CTR unik sebagaimana dihitung TikTok Shop; jangan gabungkan dengan CTR non-unik. | 7.00% |
| AG | Semua | Pembeli yang menambahkan ke keranjang | Jumlah / hitungan | Jumlah pembeli unik yang melakukan aktivitas tambah ke keranjang, sesuai definisi sumber. | 8679 |
| AH | Semua | Persentase ATC unik | Persentase | Persentase ATC berbasis metrik unik sebagaimana disediakan TikTok Shop. | 15.05% |
| AI | Semua | CTOR unik (pesanan SKU) | Persentase | CTOR unik pada grain pesanan SKU menurut definisi TikTok Shop. | 3.66% |
| AJ | Semua | GMV dengan pajak | Nominal uang (Rp) | Nilai GMV termasuk pajak sesuai pelaporan sumber; jangan ditambahkan ke GMV kolom D tanpa definisi akuntansi yang sesuai. | Rp466.671.698 |
| AK | Semua | Pajak | Nominal uang (Rp) | Nilai pajak yang dilaporkan untuk produk selama report period. | Rp0 |
| AL | Semua | GMV (dengan subsidi dari TikTok) | Nominal uang (Rp) | GMV yang mencakup subsidi TikTok sesuai definisi sumber; merupakan sudut pandang nilai terpisah, bukan komponen tambahan untuk menjumlahkan GMV kolom D. | Rp584.113.518 |
| AM | Semua | Shipping fees | Nominal uang (Rp) | Nilai biaya/pengiriman yang dilaporkan pada Product List. Jangan otomatis menyamakannya dengan biaya logistik bersih penjual. | Rp82.618.000 |
| AN | Semua | Pengembalian dana | Nominal uang (Rp) | Nilai refund yang dilaporkan terkait produk selama report period. | Rp89.092.994 |
| AO | Semua | Produk yang dikembalikan dananya | Nilai sumber | Jumlah produk/unit yang terkait pengembalian dana menurut definisi sumber. | 694 |
| AP | Semua | Pembeli yang dikembalikan dananya | Jumlah / hitungan | Jumlah pembeli terkait pengembalian dana menurut definisi sumber. | 408 |
| AQ | Semua | Impresi produk tab Toko | Jumlah / hitungan | Jumlah impresi pada Store Tab / tab Toko. Kanal/sumber terpisah dari empat grup GMV utama. | 713138 |
| AR | Semua | Klik produk tab Toko | Jumlah / hitungan | Jumlah klik produk dari Store Tab, non-unik. | 38802 |
| AS | Semua | Klik produk tab Toko unik | Jumlah / hitungan | Jumlah klik unik dari Store Tab. | 25185 |
| AT | Semua | Est. pembeli tab Toko | Jumlah / hitungan | Estimasi pembeli dari Store Tab. | 1170 |
| AU | Semua | CTR tab Toko | Persentase | CTR Store Tab sebagaimana dihitung oleh TikTok Shop. | 5.44% |
| AV | Semua | CTOR tab Toko (SKU) | Persentase | CTOR Store Tab pada grain pesanan SKU menurut definisi sumber. | 4.13% |
| AW | Semua | GMV tab Toko | Nominal uang (Rp) | GMV yang diatribusikan ke Store Tab. Tampilkan terpisah dan jangan ditambahkan ke D. | Rp258.627.932 |
| AX | Semua | Produk terjual dari tab Toko | Jumlah / hitungan | Jumlah unit terjual yang diatribusikan ke Store Tab. | 2069 |
| AY | LIVE penjual | Perolehan GMV | Nominal uang (Rp) | Nilai GMV yang diperoleh/diatribusikan ke grup kanal ini sesuai definisi sumber. Jangan dijumlahkan lagi dengan kolom GMV dan GMV tidak langsung tanpa aturan sumber. | Rp46.777.462 |
| AZ | LIVE penjual | GMV | Nominal uang (Rp) | Total GMV produk untuk report period yang tercantum di A1. | Rp31.107.229 |
| BA | LIVE penjual | GMV tidak langsung | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp15.670.233 |
| BB | LIVE penjual | Pesanan teratribusi | Jumlah / hitungan | Jumlah Order yang diatribusikan ke kanal/kelompok ini menurut definisi platform. | 223 |
| BC | LIVE penjual | Pesanan SKU teratribusi | Jumlah / hitungan | Jumlah pesanan SKU yang diatribusikan ke kanal/kelompok ini; bukan jumlah Order ID unik. | 298 |
| BD | LIVE penjual | Pesanan SKU | Jumlah / hitungan | Jumlah pesanan pada grain SKU. Berbeda dari jumlah Order ID unik. | 199 |
| BE | LIVE penjual | Pesanan SKU tidak langsung | Jumlah / hitungan | Jumlah pesanan SKU yang diatribusikan secara tidak langsung. | 99 |
| BF | LIVE penjual | Produk terjual dengan atribusi | Jumlah / hitungan | Jumlah unit produk terjual yang secara khusus diatribusikan ke kanal/kelompok ini. | 377 |
| BG | LIVE penjual | Produk terjual | Jumlah / hitungan | Jumlah unit produk terjual selama report period menurut definisi sumber. | 249 |
| BH | LIVE penjual | Produk yang terjual secara tidak langsung | Nilai sumber | Jumlah unit produk yang diatribusikan secara tidak langsung. | 128 |
| BI | LIVE penjual | Est. pembeli | Jumlah / hitungan | Estimasi jumlah pembeli menurut pelaporan TikTok Shop; bukan identitas pelanggan. | 206 |
| BJ | LIVE penjual | AOV (pesanan SKU teratribusi) | Nominal uang (Rp) | Jumlah pesanan SKU yang diatribusikan ke kanal/kelompok ini; bukan jumlah Order ID unik. | Rp156.971 |
| BK | LIVE penjual | Jumlah LIVE baru | Jumlah / hitungan | Jumlah LIVE baru yang tercatat pada report period. | 114 |
| BL | LIVE penjual | Impresi produk | Jumlah / hitungan | Jumlah impresi/tayangan produk non-unik menurut definisi sumber. | 36098 |
| BM | LIVE penjual | Klik produk | Jumlah / hitungan | Jumlah klik produk non-unik menurut definisi sumber. | 2827 |
| BN | LIVE penjual | CTR | Persentase | Click-through rate dari impresi ke klik berdasarkan definisi TikTok Shop. Tampilkan nilai sumber; jangan hitung ulang dengan denominator berbeda. | 7.83% |
| BO | LIVE penjual | Jumlah tambahkan ke keranjang | Jumlah / hitungan | Jumlah aktivitas tambah ke keranjang non-unik menurut definisi sumber. | 212 |
| BP | LIVE penjual | Persentase tambahkan ke keranjang | Persentase | Persentase ATC non-unik sebagaimana dihitung TikTok Shop. | 7.50% |
| BQ | LIVE penjual | CTOR (pesanan SKU) | Persentase | Click-to-order rate pada grain pesanan SKU sebagaimana dihitung TikTok Shop. | 10.54% |
| BR | LIVE penjual | Impresi produk unik | Jumlah / hitungan | Jumlah impresi unik menurut definisi TikTok Shop. | 27332 |
| BS | LIVE penjual | Klik unik | Jumlah / hitungan | Jumlah klik unik menurut definisi TikTok Shop. | 1648 |
| BT | LIVE penjual | CTR unik | Persentase | CTR unik sebagaimana dihitung TikTok Shop; jangan gabungkan dengan CTR non-unik. | 6.03% |
| BU | LIVE penjual | Pembeli yang menambahkan ke keranjang | Jumlah / hitungan | Jumlah pembeli unik yang melakukan aktivitas tambah ke keranjang, sesuai definisi sumber. | 159 |
| BV | LIVE penjual | Persentase ATC unik | Persentase | Persentase ATC berbasis metrik unik sebagaimana disediakan TikTok Shop. | 9.65% |
| BW | LIVE penjual | CTOR unik (pesanan SKU) | Persentase | CTOR unik pada grain pesanan SKU menurut definisi TikTok Shop. | 12.50% |
| BX | Video penjual | Perolehan GMV | Nominal uang (Rp) | Nilai GMV yang diperoleh/diatribusikan ke grup kanal ini sesuai definisi sumber. Jangan dijumlahkan lagi dengan kolom GMV dan GMV tidak langsung tanpa aturan sumber. | Rp11.419.025 |
| BY | Video penjual | GMV | Nominal uang (Rp) | Total GMV produk untuk report period yang tercantum di A1. | Rp5.347.514 |
| BZ | Video penjual | GMV tidak langsung | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp6.071.511 |
| CA | Video penjual | Pesanan teratribusi | Jumlah / hitungan | Jumlah Order yang diatribusikan ke kanal/kelompok ini menurut definisi platform. | 56 |
| CB | Video penjual | Pesanan SKU teratribusi | Jumlah / hitungan | Jumlah pesanan SKU yang diatribusikan ke kanal/kelompok ini; bukan jumlah Order ID unik. | 75 |
| CC | Video penjual | Pesanan SKU | Jumlah / hitungan | Jumlah pesanan pada grain SKU. Berbeda dari jumlah Order ID unik. | 38 |
| CD | Video penjual | Pesanan SKU tidak langsung | Jumlah / hitungan | Jumlah pesanan SKU yang diatribusikan secara tidak langsung. | 37 |
| CE | Video penjual | Produk terjual dengan atribusi | Jumlah / hitungan | Jumlah unit produk terjual yang secara khusus diatribusikan ke kanal/kelompok ini. | 94 |
| CF | Video penjual | Produk terjual | Jumlah / hitungan | Jumlah unit produk terjual selama report period menurut definisi sumber. | 45 |
| CG | Video penjual | Produk yang terjual secara tidak langsung | Nilai sumber | Jumlah unit produk yang diatribusikan secara tidak langsung. | 49 |
| CH | Video penjual | Est. pembeli | Jumlah / hitungan | Estimasi jumlah pembeli menurut pelaporan TikTok Shop; bukan identitas pelanggan. | 53 |
| CI | Video penjual | AOV (pesanan SKU teratribusi) | Nominal uang (Rp) | Jumlah pesanan SKU yang diatribusikan ke kanal/kelompok ini; bukan jumlah Order ID unik. | Rp152.254 |
| CJ | Video penjual | Jumlah video baru | Jumlah / hitungan | Jumlah video baru yang tercatat pada report period. | 0 |
| CK | Video penjual | Impresi produk | Jumlah / hitungan | Jumlah impresi/tayangan produk non-unik menurut definisi sumber. | 13472 |
| CL | Video penjual | Klik produk | Jumlah / hitungan | Jumlah klik produk non-unik menurut definisi sumber. | 439 |
| CM | Video penjual | CTR | Persentase | Click-through rate dari impresi ke klik berdasarkan definisi TikTok Shop. Tampilkan nilai sumber; jangan hitung ulang dengan denominator berbeda. | 3.26% |
| CN | Video penjual | Jumlah tambahkan ke keranjang | Jumlah / hitungan | Jumlah aktivitas tambah ke keranjang non-unik menurut definisi sumber. | 86 |
| CO | Video penjual | Persentase tambahkan ke keranjang | Persentase | Persentase ATC non-unik sebagaimana dihitung TikTok Shop. | 19.59% |
| CP | Video penjual | CTOR (pesanan SKU) | Persentase | Click-to-order rate pada grain pesanan SKU sebagaimana dihitung TikTok Shop. | 17.08% |
| CQ | Video penjual | Impresi produk unik | Jumlah / hitungan | Jumlah impresi unik menurut definisi TikTok Shop. | 8263 |
| CR | Video penjual | Klik unik | Jumlah / hitungan | Jumlah klik unik menurut definisi TikTok Shop. | 332 |
| CS | Video penjual | CTR unik | Persentase | CTR unik sebagaimana dihitung TikTok Shop; jangan gabungkan dengan CTR non-unik. | 4.02% |
| CT | Video penjual | Pembeli yang menambahkan ke keranjang | Jumlah / hitungan | Jumlah pembeli unik yang melakukan aktivitas tambah ke keranjang, sesuai definisi sumber. | 73 |
| CU | Video penjual | Persentase ATC unik | Persentase | Persentase ATC berbasis metrik unik sebagaimana disediakan TikTok Shop. | 21.99% |
| CV | Video penjual | CTOR unik (pesanan SKU) | Persentase | CTOR unik pada grain pesanan SKU menurut definisi TikTok Shop. | 15.96% |
| CW | Afiliasi | Perolehan GMV | Nominal uang (Rp) | Nilai GMV yang diperoleh/diatribusikan ke grup kanal ini sesuai definisi sumber. Jangan dijumlahkan lagi dengan kolom GMV dan GMV tidak langsung tanpa aturan sumber. | Rp338.502.767 |
| CX | Afiliasi | GMV dari LIVE | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV dari LIVE. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp396.025 |
| CY | Afiliasi | GMV LIVE afiliasi | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV LIVE afiliasi. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp272.098 |
| CZ | Afiliasi | GMV tidak langsung dari LIVE kreator | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp123.927 |
| DA | Afiliasi | GMV dari video | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV dari video. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp242.616.771 |
| DB | Afiliasi | GMV video Afiliasi | Nominal uang (Rp) | Nilai GMV untuk komponen atau subkanal yang disebut pada header: GMV video Afiliasi. Pertahankan sebagai komponen tersendiri; jangan menjumlahkannya lagi jika sudah tercakup dalam total parent. | Rp152.094.504 |
| DC | Afiliasi | GMV tidak langsung dari video kreator | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp90.522.267 |
| DD | Afiliasi | Pesanan teratribusi | Jumlah / hitungan | Jumlah Order yang diatribusikan ke kanal/kelompok ini menurut definisi platform. | 1698 |
| DE | Afiliasi | Pesanan SKU teratribusi | Jumlah / hitungan | Jumlah pesanan SKU yang diatribusikan ke kanal/kelompok ini; bukan jumlah Order ID unik. | 2131 |
| DF | Afiliasi | Produk terjual dengan atribusi | Jumlah / hitungan | Jumlah unit produk terjual yang secara khusus diatribusikan ke kanal/kelompok ini. | 2706 |
| DG | Afiliasi | Est. pembeli | Jumlah / hitungan | Estimasi jumlah pembeli menurut pelaporan TikTok Shop; bukan identitas pelanggan. | 1572 |
| DH | Afiliasi | AOV (pesanan SKU teratribusi) | Nominal uang (Rp) | Jumlah pesanan SKU yang diatribusikan ke kanal/kelompok ini; bukan jumlah Order ID unik. | Rp158.847 |
| DI | Afiliasi | Rata-rata kreator yang memosting konten harian | Jumlah / hitungan | Rata-rata jumlah kreator yang memposting konten per hari selama report period; bukan jumlah kreator individual. | 288 |
| DJ | Afiliasi | Jumlah LIVE baru | Jumlah / hitungan | Jumlah LIVE baru yang tercatat pada report period. | 144 |
| DK | Afiliasi | Jumlah video baru | Jumlah / hitungan | Jumlah video baru yang tercatat pada report period. | 198 |
| DL | Afiliasi | Impresi produk | Jumlah / hitungan | Jumlah impresi/tayangan produk non-unik menurut definisi sumber. | 1210861 |
| DM | Afiliasi | Klik produk | Jumlah / hitungan | Jumlah klik produk non-unik menurut definisi sumber. | 60183 |
| DN | Afiliasi | CTR | Persentase | Click-through rate dari impresi ke klik berdasarkan definisi TikTok Shop. Tampilkan nilai sumber; jangan hitung ulang dengan denominator berbeda. | 4.97% |
| DO | Afiliasi | Jumlah tambahkan ke keranjang | Jumlah / hitungan | Jumlah aktivitas tambah ke keranjang non-unik menurut definisi sumber. | 6963 |
| DP | Afiliasi | Persentase tambahkan ke keranjang | Persentase | Persentase ATC non-unik sebagaimana dihitung TikTok Shop. | 11.57% |
| DQ | Afiliasi | CTOR (pesanan SKU) | Persentase | Click-to-order rate pada grain pesanan SKU sebagaimana dihitung TikTok Shop. | 3.54% |
| DR | Afiliasi | Impresi produk unik | Jumlah / hitungan | Jumlah impresi unik menurut definisi TikTok Shop. | 474975 |
| DS | Afiliasi | Klik unik | Jumlah / hitungan | Jumlah klik unik menurut definisi TikTok Shop. | 39892 |
| DT | Afiliasi | CTR unik | Persentase | CTR unik sebagaimana dihitung TikTok Shop; jangan gabungkan dengan CTR non-unik. | 8.40% |
| DU | Afiliasi | Pembeli yang menambahkan ke keranjang | Jumlah / hitungan | Jumlah pembeli unik yang melakukan aktivitas tambah ke keranjang, sesuai definisi sumber. | 5639 |
| DV | Afiliasi | Persentase ATC unik | Persentase | Persentase ATC berbasis metrik unik sebagaimana disediakan TikTok Shop. | 14.14% |
| DW | Afiliasi | CTOR unik (pesanan SKU) | Persentase | CTOR unik pada grain pesanan SKU menurut definisi TikTok Shop. | 3.94% |
| DX | Afiliasi | Impresi produk (LIVE) | Jumlah / hitungan | Jumlah impresi/tayangan untuk kanal/subkanal ini. Jika header menyebut unik, gunakan sebagai metrik unik. | 35667 |
| DY | Afiliasi | Klik produk (LIVE) | Jumlah / hitungan | Jumlah klik untuk kanal/subkanal ini. Jika header menyebut unik, gunakan sebagai metrik unik. | 3244 |
| DZ | Afiliasi | CTR (LIVE) | Persentase | Click-through rate untuk kanal/subkanal ini sesuai definisi platform. Jangan hitung ulang dengan denominator yang berbeda. | 9.10% |
| EA | Afiliasi | Jumlah tambahkan ke keranjang (LIVE) | Jumlah / hitungan | Jumlah aktivitas atau pengguna tambah ke keranjang untuk kanal/subkanal ini sesuai label sumber. | 274 |
| EB | Afiliasi | Tambahkan ke keranjang (LIVE) | Nilai sumber | Jumlah aktivitas atau pengguna tambah ke keranjang untuk kanal/subkanal ini sesuai label sumber. | 8.45% |
| EC | Afiliasi | CTOR (pesanan SKU) (LIVE) | Persentase | Jumlah pesanan SKU untuk kanal/subkanal ini menurut definisi platform. | 0.09% |
| ED | Afiliasi | Impresi produk unik (LIVE) | Jumlah / hitungan | Jumlah impresi/tayangan untuk kanal/subkanal ini. Jika header menyebut unik, gunakan sebagai metrik unik. | 25435 |
| EE | Afiliasi | Klik unik (LIVE) | Jumlah / hitungan | Jumlah klik untuk kanal/subkanal ini. Jika header menyebut unik, gunakan sebagai metrik unik. | 1983 |
| EF | Afiliasi | CTR unik (LIVE) | Persentase | Click-through rate untuk kanal/subkanal ini sesuai definisi platform. Jangan hitung ulang dengan denominator yang berbeda. | 7.80% |
| EG | Afiliasi | Pengguna ATC (LIVE) | Nilai sumber | Jumlah aktivitas atau pengguna tambah ke keranjang untuk kanal/subkanal ini sesuai label sumber. | 205 |
| EH | Afiliasi | Persentase ATC unik (LIVE) | Persentase | Persentase Add-to-Cart untuk kanal/subkanal ini sebagaimana dihitung platform. | 10.34% |
| EI | Afiliasi | CTOR unik (SKU) (LIVE) | Persentase | Click-to-Order Rate untuk kanal/subkanal ini sebagaimana dihitung platform; grain pesanan SKU mengikuti header. | 0.10% |
| EJ | Afiliasi | Impresi produk (video) | Jumlah / hitungan | Jumlah impresi/tayangan untuk kanal/subkanal ini. Jika header menyebut unik, gunakan sebagai metrik unik. | 1133585 |
| EK | Afiliasi | Klik produk (video) | Jumlah / hitungan | Jumlah klik untuk kanal/subkanal ini. Jika header menyebut unik, gunakan sebagai metrik unik. | 54663 |
| EL | Afiliasi | CTR (video) | Persentase | Click-through rate untuk kanal/subkanal ini sesuai definisi platform. Jangan hitung ulang dengan denominator yang berbeda. | 4.82% |
| EM | Afiliasi | Jumlah tambahkan ke keranjang (video) | Jumlah / hitungan | Jumlah aktivitas atau pengguna tambah ke keranjang untuk kanal/subkanal ini sesuai label sumber. | 6338 |
| EN | Afiliasi | Tambahkan ke keranjang (video) | Nilai sumber | Jumlah aktivitas atau pengguna tambah ke keranjang untuk kanal/subkanal ini sesuai label sumber. | 11.59% |
| EO | Afiliasi | CTOR (pesanan SKU) (video) | Persentase | Jumlah pesanan SKU untuk kanal/subkanal ini menurut definisi platform. | 2.79% |
| EP | Afiliasi | Impresi produk unik (video) | Jumlah / hitungan | Jumlah impresi/tayangan untuk kanal/subkanal ini. Jika header menyebut unik, gunakan sebagai metrik unik. | 437256 |
| EQ | Afiliasi | Klik unik (video) | Jumlah / hitungan | Jumlah klik untuk kanal/subkanal ini. Jika header menyebut unik, gunakan sebagai metrik unik. | 37105 |
| ER | Afiliasi | CTR unik (video) | Persentase | Click-through rate untuk kanal/subkanal ini sesuai definisi platform. Jangan hitung ulang dengan denominator yang berbeda. | 8.49% |
| ES | Afiliasi | Pengguna ATC (video) | Nilai sumber | Jumlah aktivitas atau pengguna tambah ke keranjang untuk kanal/subkanal ini sesuai label sumber. | 5291 |
| ET | Afiliasi | Persentase ATC unik (video) | Persentase | Persentase Add-to-Cart untuk kanal/subkanal ini sebagaimana dihitung platform. | 14.26% |
| EU | Afiliasi | CTOR unik (SKU) (video) | Persentase | Click-to-Order Rate untuk kanal/subkanal ini sebagaimana dihitung platform; grain pesanan SKU mengikuti header. | 3.10% |
| EV | Kartu produk penjual | Perolehan GMV | Nominal uang (Rp) | Nilai GMV yang diperoleh/diatribusikan ke grup kanal ini sesuai definisi sumber. Jangan dijumlahkan lagi dengan kolom GMV dan GMV tidak langsung tanpa aturan sumber. | Rp69.972.444 |
| EW | Kartu produk penjual | GMV | Nominal uang (Rp) | Total GMV produk untuk report period yang tercantum di A1. | Rp69.972.444 |
| EX | Kartu produk penjual | GMV tidak langsung | Nominal uang (Rp) | Nilai GMV tidak langsung yang diatribusikan ke grup kanal/subkanal ini. | Rp0 |
| EY | Kartu produk penjual | Pesanan teratribusi | Jumlah / hitungan | Jumlah Order yang diatribusikan ke kanal/kelompok ini menurut definisi platform. | 318 |
| EZ | Kartu produk penjual | Pesanan SKU teratribusi | Jumlah / hitungan | Jumlah pesanan SKU yang diatribusikan ke kanal/kelompok ini; bukan jumlah Order ID unik. | 405 |
| FA | Kartu produk penjual | Pesanan SKU | Jumlah / hitungan | Jumlah pesanan pada grain SKU. Berbeda dari jumlah Order ID unik. | 405 |
| FB | Kartu produk penjual | Pesanan SKU tidak langsung | Jumlah / hitungan | Jumlah pesanan SKU yang diatribusikan secara tidak langsung. | 0 |
| FC | Kartu produk penjual | Produk terjual dengan atribusi | Jumlah / hitungan | Jumlah unit produk terjual yang secara khusus diatribusikan ke kanal/kelompok ini. | 540 |
| FD | Kartu produk penjual | Produk terjual | Jumlah / hitungan | Jumlah unit produk terjual selama report period menurut definisi sumber. | 540 |
| FE | Kartu produk penjual | Produk yang terjual secara tidak langsung | Nilai sumber | Jumlah unit produk yang diatribusikan secara tidak langsung. | 0 |
| FF | Kartu produk penjual | Est. pembeli | Jumlah / hitungan | Estimasi jumlah pembeli menurut pelaporan TikTok Shop; bukan identitas pelanggan. | 297 |
| FG | Kartu produk penjual | AOV (pesanan SKU teratribusi) | Nominal uang (Rp) | Jumlah pesanan SKU yang diatribusikan ke kanal/kelompok ini; bukan jumlah Order ID unik. | Rp172.771 |
| FH | Kartu produk penjual | Impresi produk | Jumlah / hitungan | Jumlah impresi/tayangan produk non-unik menurut definisi sumber. | 558577 |
| FI | Kartu produk penjual | Klik produk | Jumlah / hitungan | Jumlah klik produk non-unik menurut definisi sumber. | 29268 |
| FJ | Kartu produk penjual | CTR | Persentase | Click-through rate dari impresi ke klik berdasarkan definisi TikTok Shop. Tampilkan nilai sumber; jangan hitung ulang dengan denominator berbeda. | 5.24% |
| FK | Kartu produk penjual | Jumlah tambahkan ke keranjang | Jumlah / hitungan | Jumlah aktivitas tambah ke keranjang non-unik menurut definisi sumber. | 4003 |
| FL | Kartu produk penjual | Persentase tambahkan ke keranjang | Persentase | Persentase ATC non-unik sebagaimana dihitung TikTok Shop. | 13.68% |
| FM | Kartu produk penjual | CTOR (pesanan SKU) | Persentase | Click-to-order rate pada grain pesanan SKU sebagaimana dihitung TikTok Shop. | 1.38% |
| FN | Kartu produk penjual | Impresi produk unik | Jumlah / hitungan | Jumlah impresi unik menurut definisi TikTok Shop. | 396446 |
| FO | Kartu produk penjual | Klik unik | Jumlah / hitungan | Jumlah klik unik menurut definisi TikTok Shop. | 20202 |
| FP | Kartu produk penjual | CTR unik | Persentase | CTR unik sebagaimana dihitung TikTok Shop; jangan gabungkan dengan CTR non-unik. | 5.10% |
| FQ | Kartu produk penjual | Pembeli yang menambahkan ke keranjang | Jumlah / hitungan | Jumlah pembeli unik yang melakukan aktivitas tambah ke keranjang, sesuai definisi sumber. | 3012 |
| FR | Kartu produk penjual | Persentase ATC unik | Persentase | Persentase ATC berbasis metrik unik sebagaimana disediakan TikTok Shop. | 14.91% |
| FS | Kartu produk penjual | CTOR unik (pesanan SKU) | Persentase | CTOR unik pada grain pesanan SKU menurut definisi TikTok Shop. | 1.47% |

---

## 8. Panduan filter dan visualisasi

- Label filter waktu harus **Periode Laporan** atau **Report Horizon**, bukan filter tanggal harian.
- Opsi filter berasal dari report period A1 yang sudah berhasil diimpor.
- Jika hanya satu report tersedia, tampilkan satu opsi periode tersebut.
- Jika beberapa report tersedia, pilih satu snapshot/report berdasarkan periodenya.
- Jangan menggabungkan report yang periodenya saling overlap.
- Filter pencarian produk, ID Produk, sorting ranking, dan tab/channel dapat bekerja di dalam report yang dipilih.
- Tampilkan penjelas `Data agregat untuk periode ...` agar pengguna memahami bahwa metrik mencakup seluruh horizon.
- Gunakan format Rupiah untuk nominal, persentase untuk rate, bilangan untuk hitungan, dan teks untuk ID.
- Empty state digunakan jika data Product List belum diimpor; jangan menggantinya dengan data contoh.
- Pertahankan warna dan chart palette GUPALA.

## 9. Checklist sebelum rilis

- [ ] Workbook dikenali sebagai Product List dan sheet `Sheet1` ditemukan.
- [ ] A1 berhasil diparse menjadi tanggal awal dan akhir.
- [ ] Row 3 group labels dan row 4 header terdeteksi.
- [ ] Struktur 175 kolom A:FS tervalidasi.
- [ ] Data produk dimulai dari row 5 dan jumlah baris dihitung dinamis.
- [ ] Satu upload disimpan sebagai satu report/time horizon.
- [ ] Filter waktu memilih report period yang tersedia, bukan tanggal harian.
- [ ] Tidak ada pemecahan data agregat menjadi metrik harian buatan.
- [ ] Report overlap tidak digabung/ditotal otomatis.
- [ ] Rekonsiliasi D = E + H + K + R tidak menyebabkan double-counting.
- [ ] Store Tab tidak dijumlahkan ke GMV utama.
- [ ] Metrik unik dan non-unik tetap terpisah.
- [ ] Persentase di atas 100% tidak diubah diam-diam.
- [ ] Label Rentang GMV kolom C dipertahankan.
- [ ] Tidak ada klaim Creator Handle individual dari Product List.
- [ ] ROAS tidak dihitung dari total GMV bisnis.
- [ ] Nilai kosong tidak diubah menjadi nol tanpa aturan.

## 10. Instruksi singkat untuk coding agent

> Implementasikan Product List sebagai report agregat dengan satu time horizon per upload. Baca `Tanggal analisis` dari A1 dan simpan tanggal awal, tanggal akhir, label periode, nama file, waktu import, dan identitas report. Filter waktu harus memilih report period yang tersedia dari hasil import (contoh `01–03 November 2026`), bukan date picker harian custom. Saat satu report dipilih, tampilkan seluruh agregat produk untuk rentang report tersebut. Jangan memecah data menjadi tanggal harian, jangan menjumlahkan report yang overlap, dan jangan menghitung ulang metrik TikTok Shop tanpa definisi valid. Gunakan mapping 175 kolom di dokumen ini.

---

**Acuan:** `product_list_20260701(8).xlsx`, `Sheet1`, range `A1:FS136`.  
**Perhatian:** Jika format ekspor berubah, lakukan audit ulang atas metadata, group labels, header, dan posisi kolom sebelum mengubah mapping.
