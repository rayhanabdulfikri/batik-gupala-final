# Laporan Eksperimen Model Intent

## Profil Dataset & Keseimbangan Kelas

- Total baris (setelah deduplikasi): **1291**
- Rasio kelas terbesar/terkecil: **1.36x** (tidak seimbang: **tidak**)

| Intent | Jumlah contoh |
|---|---|
| di_luar_konteks | 240 |
| tanya_keuangan | 220 |
| tanya_penjualan | 297 |
| tanya_pesanan | 234 |
| tanya_produk | 300 |

## Perbandingan Konfigurasi pada Data Validasi

| Konfigurasi | Keterangan | Val Accuracy | Val Macro F1 | Val Weighted F1 | Waktu latih (detik) |
|---|---|---|---|---|---|
| tfidf_word_linear_svc_unweighted | TF-IDF kata (1,2) + LinearSVC, tanpa class_weight | 0.9845 | 0.9847 | 0.9845 | 0.161 |
| tfidf_word_linear_svc_balanced | TF-IDF kata (1,2) + LinearSVC, class_weight=balanced | 0.9845 | 0.9847 | 0.9845 | 0.071 |
| tfidf_word_logreg_balanced | TF-IDF kata (1,2) + LogisticRegression, class_weight=balanced | 0.9845 | 0.9847 | 0.9845 | 0.32 |
| tfidf_char_linear_svc_balanced | TF-IDF char_wb (2,5) + LinearSVC, class_weight=balanced | 0.9897 | 0.9899 | 0.9897 | 0.481 |

## Penyetelan Hyperparameter (C) — LinearSVC balanced

| C | Val Accuracy | Val Macro F1 | Val Weighted F1 |
|---|---|---|---|
| 0.25 | 0.9845 | 0.9847 | 0.9845 |
| 0.5 | 0.9845 | 0.9847 | 0.9845 |
| 1.0 | 0.9845 | 0.9847 | 0.9845 |
| 2.0 | 0.9845 | 0.9847 | 0.9845 |
| 4.0 | 0.9845 | 0.9847 | 0.9845 |

## Pengaruh Augmentasi Data (hanya data train)

| Skenario | Baris train | Val Accuracy | Val Macro F1 | Val Weighted F1 |
|---|---|---|---|---|
| Tanpa augmentasi (tuned) | 903 | 0.9845 | 0.9847 | 0.9845 |
| Dengan augmentasi (1x per baris train) | 1806 | 0.9845 | 0.9847 | 0.9845 |

## Konfigurasi Terpilih

- **tfidf_char_linear_svc_balanced** — TF-IDF char_wb (2,5) + LinearSVC, class_weight=balanced
- Alasan: Dipilih berdasarkan macro F1 tertinggi pada data validasi; data test hanya dipakai sekali untuk evaluasi akhir.

## Hasil pada Data Uji Tersisih

- Accuracy: **0.9948**
- Macro F1: **0.9949**
- Weighted F1: **0.9949**

| Kelas | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| di_luar_konteks | 1.0 | 1.0 | 1.0 | 36 |
| tanya_keuangan | 1.0 | 1.0 | 1.0 | 33 |
| tanya_penjualan | 1.0 | 0.9778 | 0.9888 | 45 |
| tanya_pesanan | 0.9722 | 1.0 | 0.9859 | 35 |
| tanya_produk | 1.0 | 1.0 | 1.0 | 45 |

### Confusion Matrix

| Aktual \ Prediksi | di_luar_konteks | tanya_keuangan | tanya_penjualan | tanya_pesanan | tanya_produk |
|---|---|---|---|---|---|
| di_luar_konteks | 36 | 0 | 0 | 0 | 0 |
| tanya_keuangan | 0 | 33 | 0 | 0 | 0 |
| tanya_penjualan | 0 | 0 | 44 | 1 | 0 |
| tanya_pesanan | 0 | 0 | 0 | 35 | 0 |
| tanya_produk | 0 | 0 | 0 | 0 | 45 |
