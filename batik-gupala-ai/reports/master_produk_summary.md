# Ringkasan Master Produk & Katalog SKU

- Dibuat: 2026-12-19T04:36:46.503758+00:00
- Product list: `product_list_cleaned.xlsx` → **132 produk**
- Pesanan: `Semua_Pesanan_Clean_2026-11-20_v2.xlsx` → **141 SKU unik**
- Produk dengan harga hasil cocok SKU: **23/132**
- Produk ambigu (tidak diberi harga): **0**
- Produk tanpa harga cocok: **109**

## Komposisi

| Jenis (product list) | Jumlah |
|---|---|
| Kain | 65 |
| Kemeja | 40 |
| Kemeja & Hem | 18 |
| Blouse | 5 |
| Lainnya | 3 |
| Sarung | 1 |

| Jenis (SKU pesanan) | Jumlah |
|---|---|
| Kemeja | 82 |
| Hem | 56 |
| Kain | 3 |

- Motif unik dari SKU: **25**
- Kisaran harga normal: **Rp110.000 – Rp250.000**
- Kisaran harga setelah diskon: **Rp71.999 – Rp160.000**

## Kualitas Pencocokan Harga

| Status cocok | Jumlah produk |
|---|---|
| tidak cocok | 109 |
| cocok motif | 20 |
| cocok alias | 2 |
| cocok motif tanpa warna | 1 |

## Kolom Manual (masih kosong)

| Kolom | Terisi |
|---|---|
| bahan | 0 / 132 |
| deskripsi | 0 / 132 |
| stok | 0 / 132 |
| foto_url | 0 / 132 |
| hpp (khusus internal) | 0 / 132 |

## Catatan

- Harga dihitung dari pesanan (1 Okt - 20 Nov 2026), bukan dari product list.
- Pencocokan harga bersifat konservatif: hanya motif lengkap/alias/tanpa warna yang jelas.
- Produk tanpa pasangan SKU yang cocok/ambigu tetap disertakan dengan harga kosong.
- Penyebab umum tidak cocok: produk kain di product list tidak memiliki SKU kain di pesanan, jenis Blouse/Sarung tidak ada di SKU pesanan, atau warna/motif berbeda.
- HPP, bahan, deskripsi, stok, dan foto belum ada di file DS; isi lewat template manual.
- HPP bersifat internal; jangan dimasukkan ke korpus RAG pelanggan.

## Anomali Harga SKU (5 SKU)

Harga normal berbeda antar pesanan untuk SKU yang sama (kemungkinan perubahan harga/promo):

| Seller SKU | Nilai unik harga normal |
|---|---|
| HEM-MARTANDA PUTIH - L | Rp190.000, Rp200.000 |
| HEM-MARTANDA PUTIH - S | Rp190.000, Rp200.000 |
| HEM-MARTANDA PUTIH - XL | Rp190.000, Rp200.000 |
| KMJ-MARTANDA PUTIH - XL | Rp135.000, Rp200.000 |
| KMJ-MARTANDA PUTIH - XXXL (3L) | Rp150.000, Rp200.000 |

## Produk Tanpa Harga Cocok

| Produk ID | Nama produk | Jenis | Motif | Alasan |
|---|---|---|---|---|
| 1733863883140532044 | MARTANDA KEMBANG RENTESAN - BATIK BUTTER YELLOW - baju kemeja & hem ba | Kemeja & Hem | Martanda Kembang Rentesan | tidak cocok |
| 1735190130194417484 | MARTANDA RENTESAN YELLOW BUTTER - baju kemeja & hem batik cowok modern | Kemeja & Hem | Martanda Rentesan Yellow Butter | tidak cocok |
| 1731395769962497868 | Gupala KAIN BATIK TULIS KEMEJA ATBM SUTRA BARON TANAHAN GB250925(1) Ka | Kain | Tidak tercatat | tidak cocok |
| 1730755177419933516 | LUNGLUNGAN KUNING Baju Kemeja Batik Pria Modern Bahan Katun Nyaman Ber | Kemeja | Lunglungan Kuning | tidak cocok |
| 1729597297075586892 | PARANG GENI GOLD Baju Batik Pria Kemeja Dewasa Premium Modern Bahan Ka | Kemeja | Parang Geni Gold | tidak cocok |
| 1732275872206194508 | ABSTRAK PEACH PINK - baju kemeja & hem batik cowok modern lapis furing | Kemeja & Hem | Abstrak Peach Pink | tidak cocok |
| 1731395795620038476 | Gupala KAIN BATIK TULIS KEMEJA KATUN POLOS motif DWIHONG WENING warna  | Kain | Dwihong Wening | tidak cocok |
| 1730653951765088076 | ABSTRAK SOFTBLUE Baju Batik Pria Kemeja Dewasa Premium Modern Bahan Ka | Kemeja | Abstrak Softblue | tidak cocok |
| 1730754841959696204 | PARANG LORENG EMERALD GREEN Baju Kemeja Batik Premium Pria Modern Baha | Kemeja | Parang Loreng Emerald Green | tidak cocok |
| 1729612199149930316 | Baju Kemeja Batik Pria Modern Bahan Katun Primis Lapis furing Jahitan  | Kemeja | Tidak tercatat | tidak cocok |
| 1730710207530764108 | GODONG LUKIS BURGUNDY Baju Kemeja Batik Premium Pria Modern Bahan Katu | Kemeja | Godong Lukis Burgundy | tidak cocok |
| 1730710567726319436 | PARANG GODONGAN MAROON Baju Kemeja Batik Pria Modern Bahan Katun Premi | Kemeja | Parang Godongan Maroon | tidak cocok |
| 1729579303532595020 | MEGA MENDUNG UNGU TARO Baju Batik Pria Modern Bahan Katun Premium Nyam | Lainnya | Mega Mendung Ungu Taro | tidak cocok |
| 1734581204885866316 | GEOMETRI atau SUTENA EMERALD BLUE - baju kemeja & hem batik cowok mode | Kemeja & Hem | Geometri Atau Sutena Emerald Blue | tidak cocok |
| 1729624335922464588 | Baju Kemeja Batik Pria Modern Bahan Katun Primis Nyaman Terlaris dan T | Kemeja | Kawung Geni Biru Reguler Fit | tidak cocok |
| 1729604792056055628 | PISANBALI HITAM Baju Batik Pria Kemeja Dewasa Premium Modern Bahan Kat | Kemeja | Pisanbali Hitam | tidak cocok |
| 1729579303501399884 | PARANG PISANBALI TANAHAN HITAM DENIM Batik Pria Kemeja Dewasa Premium  | Kemeja | Parang Pisanbali Tanahan Hitam Denim | tidak cocok |
| 1729597372656224076 | BURUNG TRACKING HITAM PUTIH Baju Kemeja Batik Pria Modern Bahan Katun  | Kemeja | Burung Tracking Hitam Putih | tidak cocok |
| 1732247572135839564 | SAWUNGGALING GURDO Baju Batik Kemeja Pria Bahan Katun Premium Lapis Fu | Kemeja | Sawunggaling Gurdo | tidak cocok |
| 1729597372538980172 | PARANG PISANBALI TARO Baju Kemeja Batik Pria Premium Bahan Katun Primi | Kemeja | Parang Pisanbali Taro | tidak cocok |
| 1729586800971188044 | Baju Batik Kemeja Pria Modern Termurah dan Terpopuler Anti Luntur Moti | Kemeja | Parang Godongan | tidak cocok |
| 1729726385024632652 | PARANG PISANBALI SILVER atau ABU Baju Batik Pria Kemeja Dewasa Premium | Kemeja | Parang Pisanbali Silver Atau Abu | tidak cocok |
| 1729604629290518348 | PARANG GENI MAROON Baju Batik Pria Kemeja Dewasa Premium Modern Bahan  | Kemeja | Parang Geni Maroon | tidak cocok |
| 1729579303408535372 | SAWUNGGALING TANAHAN SAGE Baju Batik Pria Kemeja Dewasa Premium Modern | Kemeja | Sawunggaling Tanahan Sage | tidak cocok |
| 1731395752354875212 | KAIN BATIK TULIS KEMEJA ATBM SUTRA BARON TANAHAN HANDMADE GB080BT | Kain | Tidak tercatat | tidak cocok |
| 1729597365344503628 | PARANG SALJU MAHOGANY Baju Batik Pria Kemeja Dewasa Premium Modern Bah | Kemeja | Parang Salju Mahogany | tidak cocok |
| 1731395769833981772 | BATIK TULIS KEMEJA KATUN POLOS GB006 | Kain | Batik Tulis | tidak cocok |
| 1731395766910879564 | KAIN KEMEJA BATIK TULIS ATBM SUTERA BARON TANAHAN grade B motif BURUNG | Kain | Burung Hong Sasmita | tidak cocok |
| 1731395740981954380 | KAIN KEMEJA BATIK TULIS KATUN LUKIS warna OCHRE GOLD motif MACAN WUKIR | Kain | Macan Wukiraga Qbrktn Lks150225 | tidak cocok |
| 1731395752463140684 | Gupala BATIK TULIS ATBM SUTRA BARON TANAHAN GB004BTA Kain Ukuran 2.60  | Lainnya | Tidak tercatat | tidak cocok |

… dan 79 produk lainnya (lihat JSON).
