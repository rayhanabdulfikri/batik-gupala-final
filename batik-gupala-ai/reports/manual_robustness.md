# Uji Generalisasi Manual

## Paraphrase Alami (pertanyaan bisnis pemilik)

- Benar: **24/25** (96.0%)

| Intent | Benar | Total |
|---|---|---|
| tanya_produk | 5 | 5 |
| tanya_penjualan | 5 | 5 |
| tanya_pesanan | 4 | 5 |
| tanya_keuangan | 5 | 5 |
| di_luar_konteks | 5 | 5 |

### Kesalahan

| Pertanyaan | Aktual | Prediksi | Keyakinan |
|---|---|---|---|
| Provinsi mana yang paling banyak menerima pesanan bulan November? | tanya_pesanan | tanya_penjualan | 0.528 |

## Pertanyaan Luar Konteks (15 kalimat baru)

- Tepat terdeteksi `di_luar_konteks`: **15/15** (100.0%)

| ID | Pertanyaan | Prediksi | Keyakinan | Status |
|---|---|---|---|---|
| OOS-01 | Siapa pemenang pemilu 2024? | di_luar_konteks | 0.5233 | Lulus |
| OOS-02 | Bagaimana cara membuat kue brownies? | di_luar_konteks | 0.5645 | Lulus |
| OOS-03 | Tolong buatkan script JavaScript untuk validasi form. | di_luar_konteks | 0.6223 | Lulus |
| OOS-04 | Berapa kurs dollar hari ini? | di_luar_konteks | 0.5305 | Lulus |
| OOS-05 | Rekomendasi lagu K-pop terbaru dong. | di_luar_konteks | 0.5527 | Lulus |
| OOS-06 | Jelaskan cara kerja fotosintesis pada tumbuhan. | di_luar_konteks | 0.6506 | Lulus |
| OOS-07 | Kapan jadwal pertandingan Liga Inggris? | di_luar_konteks | 0.4689 | Lulus |
| OOS-08 | Bagaimana tips menabung untuk beli rumah? | di_luar_konteks | 0.445 | Lulus |
| OOS-09 | Apa ibu kota negara Jepang? | di_luar_konteks | 0.5162 | Lulus |
| OOS-10 | Buatkan pantun lucu tentang kopi. | di_luar_konteks | 0.5806 | Lulus |
| OOS-11 | Bagaimana cara mengatasi anxiety? | di_luar_konteks | 0.5631 | Lulus |
| OOS-12 | Siapa penemu telepon? | di_luar_konteks | 0.5422 | Lulus |
| OOS-13 | Terjemahkan selamat malam ke bahasa Korea. | di_luar_konteks | 0.5909 | Lulus |
| OOS-14 | Berapa hasil 25 dikali 48? | di_luar_konteks | 0.3911 | Lulus |
| OOS-15 | Cara servis motor matic gimana ya? | di_luar_konteks | 0.5669 | Lulus |
