# Change Log Front-End Gupala Business Hub

Berkas ini melanjutkan catatan dev dari `batik-gupala-app.zip` (prompt awal). Setiap prompt menambah satu bagian baru di bawah.

## Prompt 1 (revisi app-1 ke-2): rollback ukuran, filter, sidebar, Data Management

### Diperbaiki
- **Ukuran font, kartu, tombol, input, modal, topbar, sidebar dikembalikan kompak** ala SaaS modern. Token memakai usulan: `--fs-base`, `--fs-secondary`, `--fs-micro`, `--fs-section`, `--fs-page-title`, `--fs-stat` (rem + clamp). Ukuran body kini `--fs-secondary`, bukan 1rem+ seperti sebelumnya (penyebab tampilan terlalu besar).
- `style.css` ditulis ulang: satu baris kosong antar blok, tanpa komentar inline.
- **Bug input kehilangan fokus**: `ModalDialog` memanggil ulang `focus()` pada dialog tiap render karena `onClose` inline masuk dependency effect. Sekarang memakai ref, fokus hanya saat dialog dibuka. `useClickOutside` juga memakai ref agar listener tidak dipasang ulang tiap ketikan.

### Ditambah
- `FilterSelect` (dropdown) menggantikan `FilterRadioGroup` (dihapus) di Marketing, Pengeluaran, Pengguna, Analitik, Periode.
- `MultiFilter` (tombol ber-ikon Funnel + panel checkbox/select/range + badge jumlah filter aktif, diterapkan lewat tombol Terapkan). Dipakai di **Produk** (jenis, status HPP, rentang harga jual, rentang HPP) dan **Transaksi** (status, kanal, provinsi, nilai pesanan; nilai disembunyikan untuk Staff).
- Pengguna: tetap 2 dropdown terpisah (peran, status).
- **Sidebar**: grup WORKSPACE, DATA MANAGEMENT, SISTEM dapat dibuka/tutup (default terbuka); dapat diciutkan di semua ukuran layar; mode rail (ikon saja, sticky) untuk desktop dan tablet (>= 768px); mobile memakai drawer. Pilihan disimpan di localStorage (`gupala-hub-sidebar`).
- **Data Management** (3 halaman): `/data/import`, `/data/history`, `/data/quality` (`ImportDataPage`, `ImportHistoryPage`, `DataQualityPage`, `DataManagementHeading`, hook `useFileImport`).
- **Kalender periode**: pilih tanggal bebas dalam satu bulan, tombol Terapkan. Blok berurutan: tanggal awal/akhir gelap, tengah emas. Terputus: semua emas. Label ringkas, mis. `1–3, 10–12 Okt 2026`.
- **Settings**: Mata uang (IDR/USD), Zona waktu (auto dari perangkat atau manual), teks `Autentikasi dua faktor aktif` hijau (merah bila nonaktif) membuka dialog, email hanya dapat diubah Master Admin, ikon mata di kolom kata sandi (Settings dan Login).
- **AI INSIGHT**: kartu dipindah ke `src/ai/AiInsightCard.jsx` (badge `AI INSIGHT`) agar mudah diganti AI Engineer.
- Ikon: Funnel, Calendar (sebelumnya fallback Info), panel sidebar, riwayat, kualitas, impor.

### Dipertahankan
Login (panel gelap, 3 checklist), menu topbar, peran dan menu per peran, Panduan, data dummy di `src/dummy/` (blok `DUMMY-DATA`), sidebar putih, topbar gelap, ikon sidebar, foto profil, scroll tabel yang dapat difokus.

### Catatan untuk Back-End (pindahkan manual ke batik-gupala-api)
- Impor file dan riwayat batch: `POST /api/v1/imports`, `GET /api/v1/imports`. `useFileImport` hanya parser client.
- Metrik Data Quality dihitung dari riwayat lokal; sebaiknya dihitung server.
- Preferensi mata uang, zona waktu, status 2FA, dan email: `PATCH /api/v1/me`; setup 2FA (QR/kode cadangan) milik Back-End.
- `GET /api/v1/insights` untuk AI INSIGHT.

### Belum diuji
Belum ada `npm install`, `npm run lint`, atau `npm run build` di lingkungan ini (tanpa jaringan). Jalankan `npm install && npm run format && npm run lint && npm run build` lebih dulu.

## Prompt 2: Multi Custom Filter Marketing dan Pengeluaran, impor bersama

- **Marketing**: Multi Custom Filter (status kampanye multi pilih, tingkat ROAS, rentang biaya iklan).
- **Pengeluaran**: Multi Custom Filter (kategori multi pilih, rentang nominal).
- **Marketplace** kini memakai hook `useFileImport` (sama seperti Impor Data); alur impor ganda dihapus. Hook mendapat `clearResults`.
- Tidak dikerjakan (sengaja): item 3 sampai 6 di `docs/NEXT_STEPS.md`.
- Belum dijalankan lint/build di lingkungan ini.

## Prompt 3: filter hari terpilih menyeluruh

- `filterByRange` kini menerima parameter `days`; diteruskan ke `dailySeries`, `expenseTotals`, `adsTotals`, `buildPnl`, `dailyProfit`.
- Laporan laba rugi, grafik harian, laba harian (Analitik), dan daftar Pengeluaran kini hanya menghitung tanggal terpilih.
- Pembanding memakai hari yang sama pada bulan sebelumnya (`shiftToPreviousMonth`), sehingga KPI dan grafik tren sejajar.
- Biaya iklan dibagi per hari aktif lalu hanya hari terpilih yang dihitung.
- Catatan: Analitik periode A/B memakai rentang sendiri (tidak terpengaruh `days`).

## Prompt 4: ukuran lebih kecil, bahasa/mata uang/zona waktu, setup Google Translate

- **Ukuran**: skala `html` 93,75% untuk lebar 768 sampai 1599px (laptop 13 inci dan menengah); token font sekunder/mikro disesuaikan; sidebar 15rem, topbar 3,25rem, padding konten dan tinggi input lebih kecil. Ukuran >= 1600px dan mobile tidak berubah.
- **Format global** (`utils/format.js`): `configureFormat` diisi oleh `LanguageProvider` (bahasa, mata uang, zona waktu, kurs). Nama bulan mengikuti bahasa (ID/EN) di semua tanggal dan label kalender; label rentang periode dihitung saat render sehingga ikut berganti bahasa.
- **Mata uang USD**: `formatRupiah` dan `formatCompactRupiah` mengonversi dengan kurs dari `fetchExchangeRate()` (`GET /api/v1/exchange-rate`), fallback `FALLBACK_USD_RATE` (blok DUMMY-DATA di `services/api.js`).
- **Zona waktu**: `formatDateTime` memakai zona dari preferensi (auto/perangkat atau manual) dengan label WIB/WITA/WIT/UTC. Tanggal transaksi berbentuk ISO tanpa jam sehingga tidak dikonversi.
- **Google Translate**: `services/translate.js` (cache localStorage, proxy `POST /api/v1/translate` di Back-End, kunci API tidak di Front-End) dan hook `useTranslatedText` untuk teks dinamis. Kamus statis tetap sumber utama; belum dipasang ke halaman mana pun.
- Catatan untuk Back-End: `GET /api/v1/exchange-rate`, `POST /api/v1/translate`.
- Belum dijalankan lint/build.

## Prompt 5: sidebar dapat ditarik, satu tombol collapse, perbaikan mobile

- **Sidebar dapat ditarik** (`SidebarResizer`): lebar 208 sampai 420px, disimpan di localStorage (`gupala-hub-sidebar-width`). Tarik melewati batas kiri untuk menciutkan ke rail ikon; klik dua kali atau tombol Home untuk reset; panah kiri/kanan untuk keyboard. Hanya tablet dan desktop (>= 768px).
- **Satu tombol collapse**: berada di kepala sidebar (dekat logo, di atas) saat sidebar terbuka; berpindah ke topbar (kiri, di atas) saat sidebar ditutup (rail). Tombol bawah sidebar dihapus. Logo tidak diubah.
- Jarak kosong dan garis pemisah antara menu terakhir dan kartu "Sumber data" (`gh-sidebar-foot`).
- **Mobile**: akar masalah menu tidak muncul adalah selector `.gh-shell.is-rail .gh-sidebar` (spesifisitas lebih tinggi) yang tetap menggeser sidebar keluar layar walau `is-open`; sudah diperbaiki. Drawer tersembunyi memakai `visibility` agar tidak bisa difokus.
- Topbar mobile satu baris (menu, aksi di kanan; pencarian turun ke baris kedua). Di bawah 480px label periode, panah, dan kode bahasa disembunyikan agar ikon tidak bertumpuk. Nama profil hanya tampil di >= 992px.
- Popover (periode, notifikasi, akun) di mobile menjadi lembar lebar penuh di bawah topbar; panel filter dibatasi lebar viewport; toast lebar penuh.
- Penjaga overflow: `min-width: 0` pada `.gh-main` dan `.gh-content`, `overflow-x: clip` pada shell.
- Belum dijalankan lint/build dan belum diuji di perangkat nyata.

## Prompt 6: logo rail, tombol tanpa border, kontras, kartu Overview, topbar terbalik warna

- **Logo sidebar saat ditutup (rail)**: penyebabnya tombol collapse tetap tampil karena utilitas Bootstrap `d-md-inline-flex` (`!important`) mengalahkan aturan rail, sehingga logo terdorong keluar. Sekarang tombol disembunyikan dengan `!important` di rail. Kepala sidebar (logo) kini sticky menempel di atas saat menu digulir.
- **Tombol collapse dan hamburger tanpa border** (`gh-icon-button`), ikon saja ala Claude.
- **Kontras**: akar masalah panah kalender dan "Hapus pilihan" terlalu terang adalah aturan `.gh-topbar .btn-outline-secondary` yang ikut menimpa tombol di dalam popover. Aturan dihapus, tombol topbar memakai kelas `gh-topbar-btn`. Tombol Sebelumnya/Berikutnya yang nonaktif kini memakai warna abu tua. Legenda grafik ("Periode pembanding") memakai warna teks muted yang sama dengan subteks.
- **Overview**: kartu "Perbandingan periode" menyorot Selisih pendapatan dan Pencairan dana (diringkas). Kartu "Pencairan dana" diganti "Aktivitas terbaru" dengan bullet lampu lalu lintas (merah: gagal/hapus, hijau: berhasil/impor, emas: perubahan lain) lewat `utils/activity.js`.
- **AI INSIGHT**: judul `✦ Insight bisnis` dan badge sejajar di satu baris (`SectionCard` prop `titleBadge`); warna ditukar (latar emas, teks gelap).
- **Topbar**: pencarian, periode, bahasa, dan lonceng berwarna terang (latar krem, teks gelap) di atas topbar gelap; ikon cari di sisi kanan field; tombol profil tanpa border. Di mobile semua ikon topbar tanpa border dan transparan agar minimalis.
- **Pencarian di tabel**: field memanjang penuh, ikon di kanan, Filter dan Urutkan di ujung pada baris yang sama.
- Belum dijalankan lint/build dan belum diuji visual.

## Prompt 7: logo rail, tombol kalender, topbar responsif

- **Logo saat sidebar ditutup**: akar masalah sebenarnya adalah `BrandLogo` memakai kelas Bootstrap `d-flex` (`display: flex !important`) pada teks `GUPALA BUSINESS HUB`, sehingga `display: none` tidak berlaku dan teks mendorong logo hingga terpotong. Kini aturan rail memakai `display: none !important` hanya untuk >= 768px (mobile tetap menampilkan teks di drawer). Logo diposisikan di tengah rail, lebar rail 4,5rem, kepala sidebar tetap sticky.
- **Tombol kalender**: `Hapus pilihan` (`gh-btn-clear`) saat hover/active kini latar gelap, teks terang, border emas; default tetap abu/putih. `Terapkan` (`gh-btn-apply`) saat hover/active kini emas lembut dengan teks dan border emas; default tetap emas penuh.
- **Topbar responsif** (>= 768px): satu baris tanpa wrap. Pencarian menyusut dan memanjang (`flex: 1 1 6rem`, maks 32rem), aksi tidak menyusut, tombol periode menyusut hingga ikon saja dengan label berelipsis. Dengan begitu lebar topbar mengikuti area utama (termasuk saat sidebar dibuka lebar). Mobile tetap: pencarian di baris kedua.
- Belum dijalankan lint/build dan belum diuji visual.

## Prompt 8: panel filter, tombol emas, kartu impor, AI INSIGHT, impor simulasi

- **Panel Multi Custom Filter**: posisi panel dihitung saat dibuka (`useLayoutEffect`); bila lebar panel melewati tepi kanan layar, panel disejajarkan ke kanan tombol (`is-end`). Lebar dibatasi `100vw - 1.5rem`, isi panel dapat digulir.
- **Tombol emas** (`.btn-gold`, berlaku global): default tetap latar emas, teks kini putih; hover dan aktif memakai emas lembut dengan teks dan border emas (sama seperti hasil revisi `Terapkan`). Override `gh-btn-apply` dihapus karena sudah global.
- **Kartu ringkasan Impor Data**: tinggi sama (`height: 100%`), 4 kolom mulai `lg`, label di atas tengah dan nilai di tengah kartu; perilaku wrap dan mobile tetap.
- **AI INSIGHT**: badge di ujung kanan header kartu, ukuran lebih kecil, latar emas lembut (seperti sorotan sidebar aktif) dan teks emas-cokelat (seperti tagline sidebar).
- **Impor simulasi** (`src/dummy/simulatedImport.js`): `SIMULATION_ENABLED = true` membuat file .csv/.xlsx apa pun diterima bila parser asli gagal. Data transaksi tidak berubah; hanya riwayat dan log aktivitas. Kata kunci nama file: `gagal` (bullet merah), `sebagian` (bullet emas), lainnya hijau. Hapus berkas ini dan percabangan `simulated` di `DataContext`/`useFileImport` saat Back-End siap.
- Belum dijalankan lint/build dan belum diuji visual.

## Prompt 9: menu WORKSPACE digabung menjadi 6, tab Laporan Keuangan dan Dana TikTok

### Diubah
- **Menu WORKSPACE dari 8 menjadi 6**: Ringkasan, Transaksi, Analitik, Produk, Laporan Keuangan, Dana TikTok. Menu Pengeluaran, Piutang TikTok, dan Penarikan & Settlement tidak lagi berdiri sendiri di sidebar (`NAV_ITEMS` di `utils/constants.js`).
- **Laporan Keuangan** (`/reports`) kini memiliki dua tab: **Laba Rugi** (isi halaman lama tanpa perubahan) dan **Pengeluaran** (isi halaman Pengeluaran lama tanpa perubahan).
- **Dana TikTok** (`/funds`, halaman baru) memiliki dua tab: **Piutang** dan **Penarikan & Settlement**. Isi kedua tab sama persis dengan halaman lamanya. Filter dan sumber datanya tetap terpisah (Piutang berupa snapshot, Penarikan memakai filter tanggalnya sendiri).
- Tab aktif disimpan di URL lewat `?tab=` (`/reports?tab=expenses`, `/funds?tab=withdrawals`). Nilai tab yang tidak dikenal kembali ke tab pertama. Tab dimuat bertahap (lazy) sehingga hanya tab yang dibuka yang diunduh.
- **Rute lama dialihkan** agar tautan lama tidak mati: `/expenses` menuju `/reports?tab=expenses`, `/receivables` menuju `/funds?tab=receivables`, `/withdrawals` menuju `/funds?tab=withdrawals`.
- Tombol "Lihat Piutang" dan "Lihat Penarikan" di Ringkasan menuju tab yang sesuai. Tombol "Ekspor laporan" tetap ke `/reports`.
- Halaman `ExpensesPage`, `ReceivablesPage`, dan `WithdrawalsPage` kini hanya mengekspor komponen isi tab (`ExpensesContent`, `ReceivablesContent`, `WithdrawalsContent`). Header halaman, `NoDataGuard`, dan judul dokumen dipindah ke komponen tab bersama.

### Ditambah
- `components/TabNav.jsx`: navigasi tab memakai gaya yang sama dengan tab Analitik (`gh-tab-link`), sehingga warna dan tampilan tidak berubah.
- `components/TabbedPage.jsx`: header, tab, dan panel isi tab yang dipakai Laporan Keuangan dan Dana TikTok. Deskripsi halaman mengikuti tab aktif (teks lama tiap halaman dipertahankan).
- `hooks/useTabParam.js`: membaca dan menulis tab aktif di parameter URL.
- `pages/FundsPage.jsx`: halaman Dana TikTok.
- Aturan cetak: navigasi tab disembunyikan saat Cetak / Simpan PDF (`.gh-tab-nav`).
- `.prettierrc.json`, `.prettierignore`, dan `.gitignore`.
- Folder `docs/` di root proyek, sejajar dengan `src/`.

### Diperbaiki
- Peringatan lint: impor `Store` ganda di `components/Icons.jsx` dihapus (alias `ShopIcon` tetap).
- `package-lock.json` disinkronkan dengan `package.json` (Vite 7.3.8) sehingga `npm ci` berhasil.
- Seluruh kode di `src/`, `scripts/`, dan berkas konfigurasi dirapikan dengan Prettier (kutip tunggal, lebar 90 karakter, koma akhir, akhir baris LF). Sebelumnya akhir baris bercampur CRLF dan LF.
- `README.md` diperbarui: menu baru, rute, struktur proyek, dan perintah `npm ci`.

### Dipertahankan (tidak diubah)
Desain, warna, ukuran teks, ikon sidebar (Dana TikTok memakai ikon dompet yang sebelumnya dipakai Pengeluaran), topbar, filter periode, dan seluruh isi halaman Ringkasan, Transaksi, Analitik, Produk, Impor Data, Riwayat Impor, Kualitas Data, Pengaturan, dan Manajemen Pengguna.

### Catatan untuk Back-End
Tidak ada perubahan endpoint. Penggabungan menu hanya memengaruhi routing Front-End.

### Pengujian
- `npm run lint`: 0 kesalahan, 0 peringatan. `npm run build` dan `npm ci` berhasil.
- Uji render otomatis (jsdom) lolos: sidebar menampilkan 6 menu WORKSPACE, tab Laba Rugi dan Pengeluaran, tab Piutang dan Penarikan & Settlement, pengalihan tiga rute lama, tautan Ringkasan, dan tab tidak dikenal kembali ke tab pertama.
- Belum diuji visual di browser dan perangkat nyata (320 sampai 1440 px).

## Prompt 10: katalog per SKU ID, panel filter mobile, penghapusan tombol tambah, pencarian pengeluaran

### Diubah
- **Katalog produk memakai SKU ID.** Kolom "Produk" diganti "SKU ID" dan berisi nilai `Seller SKU` dari file Semua pesanan (contoh `KMJ-MARTANDA PUTIH - M`). Pencarian bekerja pada SKU ID, jadi `KMJ`, `HEM`, dan `KAIN` menampilkan SKU yang sesuai. Label pencarian menjadi "Cari SKU ID".
- Kunci produk (`product.key`) sekarang berupa Seller SKU. HPP dihitung per SKU (`hppTotals` di `utils/metrics.js`). Peringkat produk (Produk terlaris dan Analitik) tetap dikelompokkan per motif dan jenis, dan HPP serta margin kelompok dihitung dari HPP tiap SKU yang terjual.
- **Data dummy Semua pesanan** dibuat ulang dari `semuapesanan_bersih.xlsx`: 1.394 baris pesanan, 141 SKU. `generateDummyData.js` membuat produk per Seller SKU dengan HPP simulasi. Data pendapatan, status pembayaran, dan penarikan tidak berubah. `scripts/build-seed.mjs` kini mengenali nama file `semuapesanan` dan `semua_pesanan`.
- **Panel Multi Custom Filter di layar di bawah 768 px** tampil di tengah layar, tepat di bawah topbar, dengan lebar maksimal lebar layar dikurangi 1 rem dan tinggi yang dibatasi (isi panel dapat digulir). Tampilan desktop dan tablet tidak berubah.
- **Buku pengeluaran** memakai `TableToolbar` seperti Katalog produk: kolom pencarian memanjang penuh dan tombol Filter berada sejajar di ujung kanan.

### Dihapus
- Tombol **Tambah produk** di Katalog produk dan tombol **Catat pengeluaran** di Buku pengeluaran, beserta jalur kode penambahan manual (form motif dan jenis, validasi, dan pembuatan kunci baru). Pop-up **Ubah produk & HPP** dipertahankan tanpa perubahan fungsi.

### Ditambah
- Pencarian di Buku pengeluaran (keterangan dan kategori).
- Deskripsi tab Pengeluaran diubah menjadi "Pantau biaya operasional dan kendalikan pengeluaran toko." karena pengeluaran tidak lagi dicatat manual.
- `normalizeSellerSku` di `utils/normalizers.js` (merapikan spasi berlebih pada Seller SKU).

### Diperbaiki
- Importer Semua pesanan tidak lagi membuang baris data pertama pada file yang sudah dibersihkan. Baris penjelasan kolom hanya dilewati bila `Order ID` pada baris itu bukan angka.

### Dipertahankan (tidak diubah)
Desain, warna, ukuran teks, ikon, filter desktop dan tablet, serta seluruh halaman lain.

### Catatan untuk Back-End
Tidak ada perubahan endpoint. Katalog produk kini dikunci dengan Seller SKU, sehingga tabel produk di database sebaiknya memakai kolom unik `seller_sku`.

### Catatan data lama
Data yang sudah tersimpan di browser sebelum revisi ini memakai kunci produk lama. Klik **Muat Data Dummy** lagi atau hapus data situs (`localStorage`) agar katalog memakai SKU ID.

### Pengujian
- `npm run lint` bersih dan `npm run build` berhasil.
- Uji render otomatis (jsdom), 12 uji lolos: katalog 141 SKU dengan HPP lengkap, kolom SKU ID, pencarian `KMJ` (82 SKU) dan `HEM` (56 SKU), tombol Tambah produk dan Catat pengeluaran tidak ada, pop-up Ubah produk & HPP tetap terbuka, pencarian pengeluaran, dan Produk terlaris di Ringkasan tetap tampil per motif dan jenis.
- CSS panel filter mobile belum diuji visual di perangkat nyata.

## Prompt 11: pencarian Dana TikTok, Multi Custom Filter di Piutang dan Penarikan, panel filter mobile, pop-up Insight bisnis

### Diperbaiki
- **Kolom pencarian di tab Piutang (Daftar Detail Piutang TikTok) dan tab Penarikan & Settlement (Riwayat Penarikan & Settlement)** tidak lagi menampilkan `[object Object]` atau halaman putih. Penyebab: `setQuery` dipasang langsung pada `onSearchChange`, sehingga objek event masuk ke state lalu `.toLowerCase()` gagal. Sekarang memakai `(event) => setQuery(event.target.value)` seperti Katalog produk, dengan `searchId` dan `searchName` yang unik.
- **Panel Multi Custom Filter di layar di bawah 768 px** tidak lagi `position: fixed` (tidak menempel di layar dan tidak menutupi topbar). Panel kembali `position: absolute` tepat di bawah tombol Filter dan ikut tergulir bersama kartu. `MultiFilter` menghitung posisi kiri dari posisi tombol sehingga lebar panel maksimal selebar layar dikurangi 0,5 rem di tiap sisi dan tidak terpotong, termasuk untuk tombol di ujung kanan kartu. Perhitungan dijalankan ulang saat ukuran layar berubah. Tampilan desktop dan tablet tidak berubah.

### Ditambah
- **Multi Custom Filter di tab Piutang**: Status Piutang, Substatus, Umur Piutang, Alasan Penunggakan, Payment Method, rentang Nominal, dan Urutkan.
- **Multi Custom Filter di tab Penarikan & Settlement**: Jenis transaksi, Status transaksi, rentang Tanggal permintaan, dan Urutkan.
- Tombol Filter berada di ujung kanan baris pencarian dengan desain, ukuran, dan aksi yang sama dengan Katalog produk. Dropdown Urutkan dan tombol Reset terpisah dihapus karena sudah ada di panel (Urutkan) dan tombol Atur ulang.
- `MultiFilter` mendukung `inputType: 'date'` pada field bertipe `range` (dua input tanggal, nilai `YYYY-MM-DD`).
- **Pop-up Insight bisnis** di Ringkasan: kartu menampilkan ringkasan 3 insight pertama, teks pengantar berakhir dengan tautan **Lihat semua** yang membuka pop-up (gaya pop-up Panduan) berisi dropdown topik (Ringkasan semua, Pendapatan, Pesanan, Produk, Iklan, Piutang). Kode berada di `src/ai/` agar mudah diganti AI Engineer: `AiInsightCard.jsx`, `AiInsightModal.jsx`, `aiInsightTopics.js`.

### Dipertahankan (tidak diubah)
Desain, warna, ukuran teks, ikon, filter desktop dan tablet, rumus metrik, dan seluruh halaman lain.

### Catatan untuk Back-End dan AI Engineer
- Tidak ada perubahan endpoint. Kontrak insight: `GET /api/v1/insights` mengembalikan `[{ key, params, topic }]`. Bila `topic` kosong, `aiInsightTopics.js` menebak topik dari teks insight.
- Topik Piutang belum punya insight dari `buildInsights`, sehingga pop-up menampilkan pesan kosong sampai AI Engineer menyediakannya.

### Pengujian
- `npm run lint` bersih dan `npm run build` berhasil.
- Belum diuji secara visual di perangkat atau browser nyata (lihat NEXT_STEPS).

## Prompt 12: kalender rentang tanggal (bagian 1: komponen dan input ketik)

### Ditambah
- **Mode pilih tanggal di `DateRangePicker`**: dua tombol **Hari bebas** (perilaku lama, tidak berubah) dan **Rentang**. Mode awal tetap Hari bebas; bila periode aktif adalah rentang kustom tanpa putus, kalender langsung terbuka di mode Rentang dengan tanggal terisi.
- **Mode Rentang** mendukung tiga cara memilih:
  1. Ketuk satu hari lalu tekan Terapkan (rentang 1 hari, satu input). Ketuk hari yang sama dua kali juga menghasilkan 1 hari.
  2. Ketuk hari awal lalu hari akhir, atau tekan dan geser pointer (mouse atau sentuh) melintasi hari-hari untuk rentang tanpa putus. Rentang dapat melewati pergantian bulan dengan klik awal, pindah bulan, lalu klik akhir.
  3. Ketik tanggal awal dan akhir pada dua input tanggal (`type="date"`, dibatasi ke rentang data). Urutan dikoreksi otomatis (awal tidak boleh melewati akhir) dan kalender berpindah ke bulan yang diketik.
- Tampilan rentang memakai gaya lama: tanggal awal dan akhir gelap, hari di tengah emas. Ringkasan di bawah kalender menampilkan rentang dan jumlah hari.
- Validasi saat Terapkan: tanggal awal dan akhir wajib terisi dan berada di dalam rentang data.
- Hook baru `src/hooks/useRangeSelection.js` (logika pilih, geser, dan ketik dipisah dari komponen). CSS baru: `.gh-cal-modes` dan `.gh-cal-grid.is-range` (`touch-action: none` hanya di mode Rentang agar geser jari tidak menggulir halaman).
- Terjemahan Inggris untuk teks baru.

### Dipertahankan (tidak diubah)
Mode Hari bebas, preset periode, desain, warna, ukuran teks, `dateRange.js`, dan integrasi `setCustom` (rentang tanpa putus disimpan sebagai `{ from, to, days: null }` sehingga filter periode dan perbandingan otomatis tetap bekerja).

### Pengujian
- `npm run lint` bersih dan `npm run build` berhasil.
- Belum diuji interaktif di browser atau perangkat nyata (geser mouse dan jari, input ketik).

## Prompt 13: kalender rentang (bagian 2): pratinjau, geser otomatis, animasi, integrasi periode

### Ditambah
- **Pratinjau rentang saat hover** (mouse dan pena): setelah hari awal diketuk, menggerakkan kursor ke hari lain menampilkan pratinjau rentang (hari tengah emas muda, hari ujung diberi garis tebal gelap). Pratinjau hilang saat kursor keluar dari grid.
- **Pratinjau di layar sentuh**: saat menggeser jari, rentang langsung tampil secara langsung. Setelah hari awal diketuk, menyentuh dan menggeser jari dari hari mana pun memperpanjang rentang dari hari awal tersebut hingga jari dilepas.
- **Pindah bulan otomatis saat drag mencapai tepi**: menggeser pointer keluar dari grid (atas atau kiri = bulan sebelumnya, bawah atau kanan = bulan berikutnya) atau ke tombol panah bulan memindahkan bulan, diulang tiap 0,65 detik selama pointer bertahan, dan rentang ikut diperpanjang ke hari pertama atau terakhir bulan tersebut (dibatasi rentang data). Pendeteksian memakai listener di `window` sehingga drag tetap berjalan walau pointer keluar dari kalender.
- **Tampilan pita rentang** ala Mobiscroll di mode Rentang: hari tengah tersambung tanpa celah horizontal, ujung awal dan akhir membulat. Warna tetap memakai token emas dan tinta yang sudah ada.
- **Animasi ganti bulan** halus (fade dan geser 4 px, 0,22 detik) dan dimatikan otomatis untuk pengguna dengan `prefers-reduced-motion`.

### Diperbaiki (integrasi periode)
- `formatDateRange` kini menampilkan satu hari dengan benar (`5 Nov 2026`), sebelumnya `5–5 Nov 2026`. Berlaku di label topbar, subjudul kartu, dan semua halaman yang memakai fungsi ini.
- Verifikasi logika (dijalankan lewat Node): rentang kustom tanpa putus disimpan sebagai `{ from, to, days: null }`, `resolveRange` mengembalikannya apa adanya, dan `previousRange` menghasilkan periode pembanding otomatis yang benar: 1 hari (5 Nov) dibanding 5 Okt, lintas bulan (28 Okt sampai 3 Nov, 7 hari) dibanding 21 sampai 27 Okt, dan satu bulan (5 sampai 12 Nov) dibanding 5 sampai 12 Okt. Halaman yang memakai `range.from` dan `range.to` (Ringkasan, Laporan, Pengeluaran, Analitik, Piutang, Penarikan) otomatis ikut.
- Hari di luar rentang data tidak lagi dapat dipilih lewat drag (`data-iso` hanya pada hari yang aktif).

### Dipertahankan (tidak diubah)
Mode Hari bebas, input ketik tanggal awal dan akhir, preset periode, validasi Terapkan, desain, warna, dan ukuran teks.

### Pengujian
- `npm run lint` bersih dan `npm run build` berhasil. Logika rentang dan periode pembanding diuji lewat skrip Node.
- Gestur pointer (hover, drag, auto-pindah bulan, animasi) belum diuji di browser atau perangkat nyata.

## Prompt 14: metrik omzet, revenue, HPP, GPM, biaya platform, dan profit per produk

### Ditambah
- **Kartu Ringkasan baru**: Omzet, Revenue, HPP, GPM (laba kotor), Total Fee, Cost/Product, Revenue/Product, dan Net Profit/Product. Nilai uang tetap mengikuti izin `finance.view` dan formatter yang ada.
- **Dua grafik perbandingan** di Ringkasan: Perbandingan Omzet dan Perbandingan Laba Kotor (Recharts `TrendChart`, palet yang sama). Keduanya mengikuti filter tanggal di topbar dan periode pembanding otomatis.
- **Ranking produk** di Ringkasan: peringkat berdasarkan nominal Omzet, lengkap dengan Qty dan % Omzet, HPP, Revenue, dan Net Profit per produk.
- **Produk terjual per jenis**: total Qty, nominal omzet, dan % omzet untuk Kemeja (KMJ), Hem (HEM), dan Kain (KAIN).
- **Impor file Invoice** (`Invoice No.`, `Issue date`, `Invoice amount (w/ tax)`) sebagai jenis file baru "Biaya Iklan" untuk menghitung Cost/Product dan Net Profit/Product.

### Diubah
- **Definisi Omzet** (`lineOmzet` di `src/utils/metrics.js`): semua `SKU Subtotal Before Discount - SKU Seller Discount`, dikurangi `SKU Subtotal Before Discount - SKU Platform Discount` untuk pesanan `Dibatalkan` dan `Return/Refund`.
- **Definisi Revenue** menjadi Omzet dikurangi Total Fee (biaya platform). Berlaku di Ringkasan, Laporan Keuangan, dan Analitik.
- **Total Fee** dihitung dari komponen biaya platform file Status pembayaran (semua kolom biaya yang tersedia, dinamis hingga 41 komponen), lalu `Total Biaya` dari file Pendapatan, lalu estimasi 18,7%. Pesanan batal tanpa data biaya aktual tidak dikenai estimasi.
- **Fee per baris** dialokasikan proporsional terhadap subtotal setelah diskon (`attachFees`) dan dipakai konsisten oleh ringkasan, grafik harian, peringkat produk, dan laporan laba rugi.
- **Laporan laba rugi** kini: Omzet - Biaya platform = Revenue - HPP = Laba kotor - iklan - pengeluaran = Laba bersih.
- **Import Data** menampilkan kartu "Biaya Iklan" dengan jumlah invoice yang tersimpan.
- Data lama yang belum memisahkan diskon penjual dan platform tetap memakai nilai `net` agar tidak berubah menjadi negatif.

### Pengujian
- `npx eslint src` bersih dan `npm run build` berhasil. Verifikasi angka memakai file contoh: Omzet Rp278.702.487, Total Fee Rp52.173.567, Revenue Rp226.528.920 (Revenue = Omzet - Fee), 72 invoice November Rp7.992.000.
- `npm run lint` penuh masih menandai folder `archives/` yang lama dan tidak dipakai aplikasi.

## Prompt 15: tab Biaya Iklan di Dana TikTok dan metrik ROAS/MER/ACoS di Analitik

### Ditambah
- **Tab Biaya Iklan** di Dana TikTok (`/funds?tab=advertising`, `src/pages/AdvertisingPage.jsx`): empat kartu (total biaya w/ tax, biaya tanpa pajak, pajak, jumlah invoice dan nominal belum dibayar), grafik biaya iklan harian berdasarkan tanggal issue, serta tabel riwayat invoice dengan pencarian nomor invoice/account, filter tanggal issue, invoice status, payment status, pengurutan, dan ekspor CSV/Excel.
- **Metrik iklan di tab Advertising Performance** (`src/utils/marketing.js` -> `getAdvertisingMetrics`): Biaya iklan, Revenue, ROAS (blended), MER, ACoS, CPA per order, Cost/Product, Revenue/Product, Net Profit/Product, Laba kotor, Laba bersih setelah iklan, dan BEP ROAS.
- **Pemeriksaan kecocokan rentang** (`getAdvertisingCoverage`): periode invoice (tanggal issue) dibanding periode Product List, lengkap dengan status sama persis, berbeda, belum ada invoice, belum ada Product List, atau tidak beririsan.

### Diubah
- **Satu periode untuk biaya dan revenue**: metrik iklan hanya dihitung pada **irisan** rentang invoice dan Product List, sehingga biaya iklan dan revenue/order/unit memakai periode yang identik. Bila rentang berbeda, tab menampilkan peringatan dan jumlah tanggal invoice di luar periode Product List.
- **Tab Advertising Performance** tidak lagi memakai `store.advertising` yang tidak pernah terisi, sehingga ROAS tidak lagi selalu tampil "belum tersedia". Sumber biaya iklan adalah invoice pada DataContext.
- **Halaman Dana TikTok** kini memiliki tiga tab (Piutang, Penarikan & Settlement, Biaya Iklan) dan deskripsi halaman mengikuti tab aktif.
- **Dokumentasi**: README (Dana TikTok, tabel jenis file, aturan perhitungan, aturan Product List, struktur proyek) diperbarui untuk ROAS blended, MER, ACoS, CPA, BEP ROAS, dan aturan rentang yang sama.

### Pengujian
- `npx eslint src` bersih dan `npm run build` berhasil.
- Uji logika `getAdvertisingCoverage` dan `getAdvertisingMetrics` lewat Node: rentang sama persis, rentang berbeda dengan irisan, tanggal invoice di luar Product List, periode tanpa invoice pada irisan, dan rentang yang tidak beririsan. Nilai ROAS/MER/ACoS/CPA/BEP ROAS dihitung dari revenue, omzet, order, unit, dan HPP periode irisan.
- Tampilan tab dan grafik belum diuji di browser atau perangkat nyata.

## Prompt 16: laporan keuangan siap cetak dan penghapusan pengeluaran toko

### Ditambah
- **Laporan keuangan cetak A4** di `/reports` (`src/components/reports/FinancialReport.jsx`) sesuai `struktur_laporan.md`: header laporan, **TOTAL ORDER ID**, **ORDER SUBSTATUS**, **PENJUALAN**, **PEMBATALAN & PENGEMBALIAN PEMESANAN**, **BIAYA POTONGAN PLATFORM** (41 komponen termasuk yang bernilai Rp0), **REVENUE**, **HPP**, **LABA KOTOR**, **BIAYA OPERATIONAL MARKETING**, **LABA BERSIH**, dan **REKONSILIASI ARUS DANA**.
- **Periode cetak bebas**: tanggal Dari/Ke sendiri, bawaan mengikuti topbar, tombol *Ikuti periode topbar*, validasi urutan tanggal, dan batas rentang data. `usePeriodData(rangeOverride)` menghitung ulang seluruh metrik untuk periode cetak tanpa mengubah filter global.
- **`buildFinancialReport`, `salesBreakdown`, `orderStatusSummary`, `feeComponentBreakdown`** di `src/utils/metrics.js` sebagai satu sumber angka laporan.
- **`PLATFORM_FEE_COMPONENTS`** (41 nama komponen biaya platform) di `src/utils/constants.js`.
- **Tombol Cetak / Simpan PDF** dengan CSS cetak `@page A4 portrait`, monokrom, header tabel berulang, dan elemen navigasi disembunyikan.

### Diubah
- **Pencairan Dana TikTok** pada section rekonsiliasi kini dihitung dari file `income_*`: jumlah kolom **Jumlah Penyelesaian Pembayaran** (sheet Detail pesanan) untuk setiap **ID Pesanan/Penyesuaian** yang berelasi dengan **Order ID** pada `Semua_pesanan_*`. Fungsi `settlementBreakdown(lines, earnings)` mengabaikan baris penyesuaian tanpa Order ID terkait dan melaporkan cakupan Order ID periode.
- **Laporan keuangan lama (tab Laba Rugi dan Pengeluaran) dihapus**; halaman `/reports` kini satu laporan cetak. Halaman dan menu Pengeluaran dihapus, route `/expenses` dialihkan ke `/reports`, dan `src/pages/ExpensesPage.jsx` dihapus.
- **Dokumentasi** README (fitur Laporan Keuangan, tabel metrik laporan, sumber pencairan) diperbarui.

### Pengujian
- `npx eslint src` bersih dan `npm run build` berhasil.
- Uji Node `settlementBreakdown`: order dengan dua baris penyelesaian dijumlahkan, order tanpa baris penyelesaian tidak dihitung, dan baris di luar periode diabaikan.
- Tata letak cetak belum diuji lewat dialog cetak browser atau PDF sungguhan.
