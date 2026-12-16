# Saran Lanjutan (prompt berikutnya)

1. Jalankan `npm run format && npm run lint && npm run build`, perbaiki temuan; uji ulang bug fokus input di Login dan Settings (akar masalah Login belum terbukti, perbaikan terkonfirmasi untuk modal).
2. (Selesai di prompt 2) Multi Custom Filter untuk **Marketing** (status, ROAS min/max, biaya) dan **Pengeluaran** (kategori, rentang nominal); saat ini keduanya dropdown.
3. (Selesai di prompt 2) Marketplace masih memiliki alur impor sendiri: refactor ke `useFileImport` agar tidak redundan; tentukan apakah halaman Marketplace tetap ada.
4. (Selesai di prompt 3) Filter hari terpilih untuk laba rugi dan grafik. Sisa: terjemahkan nama bulan pada label kalender.
5. Mata uang USD: konversi kurs dari API; zona waktu: terapkan ke `formatDateTime`.
6. Aset Figma: salin 26 SVG dari `BatikGupala-FigmaMake/public/assets` dengan nama semantik (`icon-*.svg`) dan atribut `alt`; bandingkan ikon sidebar (ikon saat ini tetap, sesuai instruksi).
7. Detail batch: tampilkan daftar baris ditolak dan alasannya.
8. Audit visual semua halaman di 3 lebar layar (mobile, tablet, desktop) terhadap Figma.

## Setelah prompt 4
- Cek visual 13 inci (1280 sampai 1440px): bila masih besar, turunkan `html` ke 90% atau kecilkan `--fs-base`.
- Pasang `useTranslatedText` pada teks dinamis (AI INSIGHT) setelah proxy Back-End tersedia.
- Zona waktu belum memengaruhi pengelompokan harian (data ISO tanpa jam).
- Item lama: 26 SVG Figma bernama semantik + `alt`, audit visual mobile/tablet/desktop.

## Setelah prompt 5
- Uji manual di lebar 320, 360, 390, 430, 768, 1024, 1280px: topbar, drawer, popover, tabel, modal.
- Audit tiap halaman terhadap overflow horizontal (tabel panjang, grafik Recharts, tab Data Management).
- 26 SVG Figma bernama semantik + `alt` dan audit visual terhadap Figma (ditunda sesuai permintaan).

## Setelah prompt 6
- Cek visual: logo rail, kontras popover kalender, bullet Aktivitas terbaru, badge AI INSIGHT, topbar terang.
- Back-End sebaiknya mengirim `level` pada aktivitas agar warna bullet tidak bergantung kata kunci judul.
- Bandingkan detail kartu Overview dengan Figma; 26 SVG Figma bernama semantik + `alt` dan audit visual (ditunda).

## Setelah prompt 7
- Uji topbar pada lebar area utama 350 sampai 700px (sidebar lebar vs sempit) dan zoom browser 80 sampai 150%.
- 26 SVG Figma bernama semantik + `alt` dan audit visual (ditunda).

## Setelah prompt 8
- Teks putih pada tombol emas (#E09F1F) berkontras rendah (sekitar 2,3:1, di bawah WCAG AA). Pertimbangkan emas lebih gelap untuk teks putih atau tebalkan teks bila tim menyetujui.
- Uji panel filter di Produk, Transaksi, Marketing, Pengeluaran pada lebar 360, 768, 1280px.
- Uji impor simulasi: file bernama `gagal.csv`, `sebagian.csv`, `data.xlsx`.
- 26 SVG Figma bernama semantik + `alt` dan audit visual (ditunda).

## Setelah prompt 9
- Cek visual tab pada lebar 320, 360, 390, 768, 1024, dan 1440 px: baris tab Laporan Keuangan dan Dana TikTok harus membungkus atau dapat digulir tanpa overflow.
- Uji Cetak / Simpan PDF pada tab Laba Rugi (tab navigasi harus tersembunyi) dan pastikan tab Pengeluaran tidak ikut tercetak.
- Pindahkan unduhan "Pengeluaran toko (CSV)" dari tab Laba Rugi ke tab Pengeluaran bila ingin lebih rapi (opsional, menunggu persetujuan).
- Opsi menu lebih ringkas: gabungkan Transaksi dan Produk menjadi satu menu "Penjualan" dengan tab Transaksi dan Katalog & HPP (5 menu). Belum dikerjakan, menunggu keputusan.
- Tambahkan kamus terjemahan untuk teks tab baru ("Laba Rugi", "Piutang", "Dana TikTok", "Tab Dana TikTok") bila bahasa Inggris diaktifkan kembali.
- Perbaikan minor yang dijadwalkan di prompt berikutnya (daftar menyusul dari author).
- Item lama yang masih tertunda: kontras teks putih pada tombol emas, uji panel filter di Produk, Transaksi, dan Pengeluaran pada lebar 360, 768, 1280 px, daftar baris ditolak per batch impor, dan 26 SVG Figma bernama semantik dengan `alt`.

## Setelah prompt 10
- **Kalender rentang tanggal** (belum dikerjakan, tergolong besar): selain pilih hari bebas, tambahkan mode rentang seperti contoh Mobiscroll (satu hari, rentang tanpa putus dengan geser/klik awal dan akhir, serta ketik manual tanggal awal dan akhir). Disarankan dibagi dua prompt: (1) komponen rentang dan input ketik di `DateRangePicker`, (2) integrasi dengan filter hari terpilih dan uji mobile.
- **Insight bisnis dengan pop-up** (belum dikerjakan, tergolong sedang): tambahkan tautan "Lihat semua" setelah teks ringkasan di kartu Insight bisnis, ubah teks placeholder menjadi teks versi final, dan buka pop-up (gaya pop-up Panduan) berisi dropdown topik (Semua, Pesanan, Produk, Piutang, dan lainnya) dengan hasil lengkap. Logika dan teks insight dipisah di folder `src/ai/` agar mudah diganti AI Engineer.
- Cek visual panel Multi Custom Filter pada lebar 320, 360, 390, dan 767 px di halaman Produk, Transaksi, Laporan Keuangan (tab Pengeluaran), Piutang, dan Penarikan. Pastikan panel tidak tertutup keyboard virtual.
- Konfirmasi tingkat SKU ID: saat ini satu baris per Seller SKU lengkap dengan ukuran (141 baris). Bila lebih baik satu baris per SKU dasar tanpa ukuran, ubah `normalizeSellerSku` dan kunci produk di satu tempat.
- Teks "Catat biaya operasional" di bagian lain (jika ada) dan teks bantuan yang masih menyebut menambah produk atau pengeluaran manual perlu diperiksa.
- Item lama yang masih tertunda: kontras teks putih pada tombol emas, daftar baris ditolak per batch impor, dan SVG Figma bernama semantik dengan `alt`.

## Setelah prompt 11
- **Kalender rentang tanggal** (belum dikerjakan, besar): mode satu hari, rentang tanpa putus (geser atau klik awal dan akhir), dan input ketik tanggal awal dan akhir di `DateRangePicker`. Dibagi dua prompt: (1) komponen rentang dan input ketik, (2) integrasi dengan filter hari terpilih dan uji mobile.
- Uji manual panel Multi Custom Filter pada lebar 320, 360, 390, dan 767 px di Produk, Transaksi, Piutang, dan Penarikan: pastikan panel tepat di bawah tombol, tidak terpotong, dan tidak menutupi topbar saat halaman digulir.
- Uji pencarian di tab Piutang dan Penarikan (ketik Order ID, alasan, dan ID referensi) serta filter tanggal permintaan di Penarikan.
- Uji pop-up Insight bisnis (dropdown topik, tombol Escape, fokus kembali ke tautan Lihat semua).
- Terjemahan: nama topik insight dan label baru sudah ditambahkan, tinjau bila bahasa Inggris diaktifkan.
- Item lama yang masih tertunda: kontras teks putih pada tombol emas, daftar baris ditolak per batch impor, dan SVG Figma bernama semantik dengan `alt`.

## Setelah prompt 12
- **Kalender bagian 2 (integrasi)**: pastikan rentang dari mode Rentang terbaca benar di semua halaman yang memakai periode (Ringkasan, Transaksi, Laporan, Piutang, Penarikan), termasuk periode pembanding otomatis dan label topbar. Tambahkan opsi menyimpan mode terakhir bila perlu.
- Uji manual kalender (Anda sendiri yang menguji mobile): geser mouse dan jari melintasi hari, ketuk dua kali hari yang sama, ketik tanggal di luar rentang data, pindah bulan di tengah pemilihan, serta lebar popover pada 320 sampai 390 px.
- Pertimbangkan hover pratinjau rentang di desktop setelah klik hari awal, dan penggeseran otomatis bulan saat drag mencapai tepi kalender (belum ada).
- Terjemahkan nama bulan pada label kalender (item lama).
- Item lama yang masih tertunda: kontras teks putih pada tombol emas, daftar baris ditolak per batch impor, dan SVG Figma bernama semantik dengan `alt`.

## Setelah prompt 13
- Uji manual kalender mode Rentang (desktop dan mobile): hover pratinjau, geser jari dari hari awal, drag ke tepi untuk pindah bulan (kecepatan 0,65 detik mungkin perlu disetel), ketuk dua kali hari yang sama, dan ketik tanggal.
- Tentukan apakah kalender perlu dua bulan berdampingan di layar lebar (seperti `pages={2}` pada contoh Mobiscroll). Belum dikerjakan karena lebar popover saat ini satu bulan.
- Periode pembanding untuk rentang 1 bulan penuh atau rentang lintas tahun belum diverifikasi secara visual di grafik tren.
- Opsional: simpan mode kalender terakhir (Hari bebas atau Rentang) di localStorage.
- Item lama: terjemahan nama bulan pada label kalender, kontras teks putih pada tombol emas, daftar baris ditolak per batch impor, dan SVG Figma bernama semantik dengan `alt`.
