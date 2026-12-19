# Laporan Eksperimen Model Sentimen

> Sumber data: **Contoh data sementara (bukan dataset internal DS) — ganti dengan data/raw/sentiment_internal.csv** (`data\samples\sentiment_sample.csv`). Ini baru data contoh sementara; letakkan dataset internal di `data/raw/sentiment_internal.csv` lalu jalankan ulang training.

- Total baris bersih: **103**
- Rasio kelas terbesar/terkecil: **1.57x** (tidak seimbang: **ya**)

| Kelas | Jumlah contoh |
|---|---|
| negatif | 40 |
| positif | 63 |

## Perbandingan Konfigurasi pada Data Validasi

| Konfigurasi | Keterangan | Val Accuracy | Val Macro F1 | Val Weighted F1 | Waktu latih (detik) |
|---|---|---|---|---|---|
| tfidf_word_linear_svc_unweighted | TF-IDF kata (1,2) + LinearSVC, tanpa class_weight | 0.4667 | 0.4643 | 0.4714 | 0.005 |
| tfidf_word_linear_svc_balanced | TF-IDF kata (1,2) + LinearSVC, class_weight=balanced | 0.6 | 0.5982 | 0.5929 | 0.005 |
| tfidf_word_logreg_balanced | TF-IDF kata (1,2) + LogisticRegression, class_weight=balanced | 0.5333 | 0.5333 | 0.5333 | 0.009 |
| tfidf_char_linear_svc_balanced | TF-IDF char_wb (2,5) + LinearSVC, class_weight=balanced | 0.3333 | 0.3304 | 0.3393 | 0.012 |

## Penyetelan Hyperparameter (C)

| C | Val Accuracy | Val Macro F1 | Val Weighted F1 |
|---|---|---|---|
| 0.25 | 0.6 | 0.5982 | 0.5929 |
| 0.5 | 0.6 | 0.5982 | 0.5929 |
| 1.0 | 0.6 | 0.5982 | 0.5929 |
| 2.0 | 0.5333 | 0.5333 | 0.5333 |
| 4.0 | 0.4667 | 0.4643 | 0.4714 |

## Pengaruh Augmentasi

| Skenario | Baris train | Val Accuracy | Val Macro F1 | Val Weighted F1 |
|---|---|---|---|---|
| Tanpa augmentasi (tuned) | 72 | 0.6 | 0.5982 | 0.5929 |
| Dengan augmentasi (1x per baris train) | 144 | 0.5333 | 0.5333 | 0.5333 |

## Konfigurasi Terpilih

- **tfidf_word_linear_svc_balanced_tuned** — TF-IDF kata (1,2) + LinearSVC C=0.25, class_weight=balanced

## Hasil pada Data Uji Tersisih

- Accuracy: **0.625**
- Macro F1: **0.5636**
- Weighted F1: **0.6045**

| Kelas | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| negatif | 0.5 | 0.3333 | 0.4 | 6 |
| positif | 0.6667 | 0.8 | 0.7273 | 10 |

### Confusion Matrix

| Aktual \ Prediksi | negatif | positif |
|---|---|---|
| negatif | 2 | 4 |
| positif | 2 | 8 |
