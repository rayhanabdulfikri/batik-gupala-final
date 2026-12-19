# Panduan Dataset Sentimen (Positif / Negatif)

Dokumen ini menjelaskan **apa itu model sentimen, kenapa datanya belum ada, dari mana mendapatkannya, cara melabeli, dan cara memasukkannya ke layanan AI**. Ditulis untuk tim Batik Gupala (Asah 2026).

> **Status keputusan tim:** tidak ada data ulasan pelanggan di seluruh file DS yang tersedia (pesanan, income, produk, iklan, onhold). Model sentimen saat ini **hanya demo pipeline** memakai 103 kalimat contoh berlabel (`sample_placeholder`); jangan mengklaim angka sentimen sebagai hasil final atau menampilkannya seolah-olah ulasan nyata. Panduan ini tetap berlaku bila kelak data ulasan asli tersedia.

---

## 1. Sentimen itu apa?

Model sentimen membaca **teks ulasan pelanggan** lalu menentukan nadanya:

| Teks ulasan | Label |
|---|---|
| "Bahannya adem, jahitannya rapi, puas banget" | `positif` |
| "Barang datang terlambat dan jahitan lepas" | `negatif` |

Bedanya dengan model intent:

| Model | Pertanyaan yang dijawab | Contoh input |
|---|---|---|
| **Intent** | Pelanggan ini **mau apa**? | "Harga kemeja Martanda berapa?" → `tanya_produk` |
| **Sentimen** | Pelanggan ini **puas atau kecewa**? | "Kemejanya bagus, saya suka" → `positif` |

Jadi sentimen **bukan chatbot** dan **bukan data transaksi**. Ini model terpisah yang membaca ulasan.

---

## 2. Kenapa file DS yang ada belum bisa dipakai?

Tim DS sudah mengonfirmasi bahwa **tidak ada data ulasan pelanggan** di seluruh file yang ada (`Semua_Pesanan_Clean`, `income`, `product_list`, `Invoice_Iklan`, `Onhold`). Semua file itu berisi **transaksi, keuangan, dan analitik produk**; tidak ada satu pun kolom berisi **teks ulasan pelanggan**. Karena itu model sentimen tidak bisa dilatih dari data DS yang sekarang dan hanya memakai data contoh sementara sebagai demo pipeline.

Model sentimen tidak bisa dilatih dari:

- status pesanan (`Selesai`, `Dibatalkan`),
- harga atau diskon,
- nama produk,
- jumlah penjualan.

Yang dibutuhkan adalah **kalimat ulasan + label**. Karena itu dataset ini harus dikumpulkan terpisah.

---

## 3. Dari mana data sentimen didapat?

Urutkan dari yang paling baik:

### A. Ekspor ulasan asli dari TikTok Shop (paling baik, data primer)

1. Buka **TikTok Shop Seller Center**.
2. Cari menu **Ulasan / Reviews / Rating & Ulasan**.
3. Pilih produk atau periode, lalu cek apakah ada tombol **Ekspor / Export**.
4. Jika tidak ada ekspor, salin ulasan secara manual dari halaman ulasan ke Excel/CSV.
5. Simpan hanya **teks ulasan** dan **bintang/rating** (nama pembeli tidak perlu).

Ini data primer dari UMKM, jadi paling sesuai dengan quest.

### B. Ulasan dari kanal lain

Jika ada penjualan/komentar di:

- WhatsApp,
- Instagram/TikTok komentar,
- Shopee/Tokopedia (jika ada),
- Google Maps,

kumpulkan teksnya dengan cara yang sama. Tetap anonimkan nama dan nomor telepon.

### C. Dataset publik Bahasa Indonesia (cadangan)

Contoh: dataset sentimen ulasan produk/aplikasi berbahasa Indonesia (mis. SmSA/IndoNLU). Boleh dipakai **hanya jika data primer tidak tersedia**, dengan syarat:

- cantumkan sumber dan lisensinya di README,
- tulis jelas bahwa data publik, bukan data Batik Gupala,
- sadari domainnya berbeda (ulasan aplikasi/tempat wisata ≠ ulasan batik).

### D. Data sintetis / template (hanya untuk uji pipeline)

Ini satu-satunya yang dipakai saat ini: `data/samples/sentiment_sample.csv` (103 baris buatan). Fungsinya hanya memastikan pipeline training dan endpoint berjalan. **Jangan diklaim sebagai performa final** dan jangan ditampilkan seolah-olah hasil ulasan asli.

### E. Pre-label dengan LLM, lalu verifikasi manusia (opsional, kalau ulasan banyak)

Kalau punya 1.000+ ulasan, LLM bisa memberi label awal, lalu manusia memeriksa. Tetap harus ada verifikasi manual karena LLM bisa salah pada sarkasme/ulasan campuran.

---

## 4. Berapa banyak data?

| Jumlah | Kualitas evaluasi |
|---|---|
| < 100 | Terlalu kecil, metrik tidak stabil |
| 200 | Minimum; test hanya ~30 baris, angka bisa naik-turun |
| **400–500** | **Disarankan**; test ~60–75 baris, lebih stabil |
| > 1.000 | Lebih baik lagi, terutama untuk variasi bahasa |

Komposisi kelas:

- Ideal: sekitar 50:50, misalnya 250 positif + 250 negatif.
- Kenyataan ulasan TikTok biasanya **didominasi positif** (80–90%). Jangan buang positif hanya untuk menyeimbangkan; kumpulkan **lebih banyak negatif** dari ulasan bintang 1–2, komplain, retur, dan pesan keluhan.
- Usahakan minimal **80–100 contoh negatif** agar model belajar pola keluhan.
- Rasio > 1,5x akan ditandai tidak seimbang dan ditangani dengan `class_weight="balanced"`; evaluasi tetap memakai **Macro F1**, bukan accuracy saja.

Catatan pembagian data: 70% train / 15% validasi / 15% test. Dengan 500 baris → 350/75/75. Dengan 200 baris → 140/30/30 (test sangat kecil).

---

## 5. Format file yang dibutuhkan

Simpan sebagai **CSV UTF-8** dengan header persis:

```csv
text,label
"Bahannya adem dan jahitannya rapi, puas banget",positif
"Barang datang terlambat dan jahitan lepas",negatif
```

Aturan:

- Satu ulasan = satu baris.
- Kolom `text` berisi kalimat ulasan asli (boleh ada slang/typo; jangan dirapikan berlebihan).
- Kolom `label` berisi `positif` atau `negatif`.
- Jika teks mengandung koma, bungkus dengan tanda kutip `"..."`.
- Jangan menambahkan kolom indeks di depan.
- Kolom tambahan seperti `catatan` boleh ada saat melabeli, tetapi **hapus sebelum training** (script hanya membaca `text` dan `label`; kolom lain diabaikan, tetapi lebih aman dibersihkan).
- Simpan di:

```text
batik-gupala-ai/data/raw/sentiment_internal.csv
```

Folder `data/raw/` sudah di-`.gitignore`, jadi data pelanggan tidak ikut ter-commit.

---

## 6. Cara melabeli (panduan singkat)

### Label `positif`

- Pujian kualitas: "bahan adem", "jahitan rapi", "kain tebal".
- Sesuai ekspektasi: "sesuai foto", "ukuran pas", "warna cantik".
- Pujian layanan: "pengiriman cepat", "packing aman", "admin ramah".
- Loyalitas: "sudah beli berkali-kali", "recommended".

### Label `negatif`

- Produk cacat/rusak: "jahitan lepas", "kain robek", "noda".
- Tidak sesuai: "warna beda", "motif beda", "ukuran meleset".
- Masalah layanan: "terlambat", "salah kirim", "packing rusak".
- Komplain/retur: "minta tukar", "uang belum kembali".

### Kasus khusus

| Kasus | Cara memberi label |
|---|---|
| Ulasan campuran: "bahannya bagus tapi pengiriman lama" | Pilih nada **dominan**. Jika sama kuat, **keluarkan** dari dataset. |
| Sarkasme: "bagus banget, padahal jahitannya lepas" | Baca konteks; jika merendahkan kualitas → `negatif`. Jika ragu, keluarkan. |
| Netral: "barang sudah sampai", "warna biru" | **Keluarkan** (quest hanya butuh 2 kelas). Jangan dipaksa positif/negatif. |
| Pertanyaan: "kak ini ready?" | **Keluarkan**; itu bukan ulasan. |
| Singkat: "ok", "bagus" | Boleh, tetapi kurang informatif. Prioritaskan ulasan ≥ 5 kata. |
| Ulasan hanya bintang tanpa teks | Tidak bisa dipakai; keluarkan. |
| Mengandung nama/HP/alamat | Hapus bagian pribadi sebelum disimpan. |

Tips konsistensi:

1. Tulis aturan label di satu halaman (dokumen ini bisa dipakai).
2. Labeli 20 baris bersama teman, bandingkan; perbaiki aturan jika sering beda.
3. Minta satu orang memeriksa acak 10% hasil labeling.

---

## 7. Setelah dataset siap: latih dan uji

Letakkan file di `data/raw/sentiment_internal.csv`, lalu dari folder `batik-gupala-ai`:

```powershell
# 1. Latih ulang model sentimen
.\.venv\Scripts\python.exe -m training.train_sentiment

# 2. Lihat laporan
Get-Content reports\sentiment_experiments.md
Get-Content reports\sentiment_dataset_profile.json

# 3. Restart layanan agar model baru dimuat
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Yang harus dicek di laporan:

- `datasetKind` berubah menjadi `internal_ds` (bukan `sample_placeholder`).
- Jumlah baris dan komposisi kelas masuk akal.
- Accuracy, Macro F1, Weighted F1, precision/recall per kelas.
- Confusion matrix: berapa negatif yang salah diprediksi positif, dan sebaliknya.

Uji endpoint:

```powershell
curl.exe -X POST http://localhost:8000/sentiment `
  -H "Content-Type: application/json" `
  -d '{\"text\":\"Bahannya adem dan jahitannya rapi, puas banget\"}'
```

Respons berisi `label`, `confidence`, `scores`, `model`, `dataset`, `datasetLabel`.

---

## 8. Setelah model jadi, tampilkan di mana?

Side quest meminta hasil model sentimen **tampil di aplikasi web atau dashboard DS**. Pilihan:

1. **Dashboard Streamlit DS** (`cleaning data/app.py`): tambah tab "Sentimen Ulasan" yang menampilkan jumlah positif/negatif per produk/periode dan contoh ulasan.
2. **Web app**: tampilkan badge sentimen pada daftar ulasan, atau ringkasan sentimen di halaman produk.
3. **AI Insight**: kirim agregat sentimen ke `/insights` agar dinarasikan bersama metrik lain.

Alur yang benar:

```text
Frontend → Express /api/v1/sentiment → FastAPI /sentiment
```

Jangan memanggil FastAPI langsung dari browser dan jangan menaruh API key di frontend.

---

## 9. Ekspektasi hasil (jujur)

- Dengan 400–500 ulasan asli dan label konsisten, Macro F1 biasanya berada di kisaran **0,75–0,90** untuk teks ulasan pendek. Angka pasti tergantung kualitas label dan variasi bahasa.
- Dengan 200 baris, hasil bisa terlihat bagus/turun drastis hanya karena test set sangat kecil.
- Angka sekarang (Macro F1 uji **0,5636**) berasal dari 103 kalimat contoh buatan dan **bukan** performa final.
- Jangan membandingkan angka model sentimen dengan model intent; keduanya tugas berbeda.

---

## 10. Hubungan dengan item lain

| Item | Perlakuan |
|---|---|
| **Master produk dari product list + orders** | Sudah dibuat oleh `scripts/build_master_products.py`: `data/processed/master_produk.csv` (132 produk), `master_sku.csv` (141 SKU), dan template isian manual `data/templates/master_produk_manual.csv`. Harga tidak ada di product list; diambil dari orders: `SKU Unit Original Price` (harga normal) dan `SKU Subtotal After Discount / Quantity` (harga setelah diskon). Baru 23/132 produk yang cocok harga secara konservatif; lihat `reports/master_produk_summary.md`. |
| **HPP kosong, diisi manual** | Simpan di tabel terpisah (mis. `product_cost`) untuk dashboard. **Jangan** masukkan HPP/margin ke RAG publik/pelanggan; untuk asisten bisnis internal, HPP hanya boleh dipakai bila pemilik mengizinkannya. |
| **Deskripsi tidak ada** | Tidak wajib untuk RAG; chatbot bisa menjawab dari atribut terstruktur (motif, jenis, ukuran, harga). Jangan mengarang bahan/deskripsi. Jika ingin ada deskripsi, seller menulis 1–2 kalimat faktual per produk/motif. |
| **Harga dari "original price"** | Gunakan `SKU Unit Original Price` sebagai harga normal dan `SKU Subtotal After Discount` sebagai harga setelah diskon. Jangan memakai `Order Amount` untuk harga satuan karena tidak konsisten dengan kolom detail. |
| **Tidak ada chat pelanggan** | Dataset intent tetap sintetis (sudah didokumentasikan). Q&A untuk **AI business assistant milik pemilik** juga **bukan** data sentimen dan **tidak dimasukkan ke RAG pelanggan** karena berisi pertanyaan/angka internal pemilik (penjualan, keuangan, HPP). Jika ingin dipakai, buat asisten internal terpisah. |

---

## 11. Checklist cepat

- [ ] (Blocker saat ini) Sediakan data ulasan asli — tim DS sudah konfirmasi belum ada.
- [ ] Kumpulkan 400–500 ulasan asli (utamakan TikTok Shop).
- [ ] Anonimkan nama/HP/alamat.
- [ ] Labeli `positif`/`negatif` dengan aturan di atas.
- [ ] Pastikan minimal ~80–100 negatif.
- [ ] Simpan `data/raw/sentiment_internal.csv` (header `text,label`, UTF-8).
- [ ] Jalankan `python -m training.train_sentiment`.
- [ ] Cek `reports/sentiment_experiments.md` dan pastikan `internal_ds`.
- [ ] Restart layanan dan uji `POST /sentiment`.
- [ ] Tampilkan hasilnya di dashboard DS atau web app.
- [ ] Perbarui angka metrik di `README-AI.md` (jangan pakai angka placeholder).
