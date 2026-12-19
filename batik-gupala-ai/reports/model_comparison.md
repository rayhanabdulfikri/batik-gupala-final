# Perbandingan Model LLM: Dattio AI (DeepSeek) vs Gemini

Pertanyaan yang sama dikirim ke pipeline `/chat` (intent + RAG pgvector) dengan mode model berbeda.

| No | Pertanyaan | Mode | Model | Status | Latensi (ms) |
|---|---|---|---|---|---|
| 1 | Berapa penjualan bulan November 2026? | Dattio AI (DeepSeek) | `deepseek-v4-pro` | OK | 38269 |
| 2 | Produk apa yang paling laku bulan Oktober 2026? | Dattio AI (DeepSeek) | `deepseek-v4-pro` | OK | 2437 |
| 3 | Berapa persen pesanan yang dibatalkan bulan November 2026? | Dattio AI (DeepSeek) | `deepseek-v4-pro` | OK | 2127 |
| 4 | Berapa total biaya platform bulan Oktober 2026? | Dattio AI (DeepSeek) | `deepseek-v4-pro` | OK | 2142 |
| 5 | Berapa dana yang belum cair di TikTok Shop? | Dattio AI (DeepSeek) | `deepseek-v4-pro` | OK | 2225 |
| 6 | Berapa laba bersih bulan Oktober 2026? | Dattio AI (DeepSeek) | `deepseek-v4-pro` | OK | 2457 |
| 7 | Berapa penjualan bulan November 2026? | Gemini | `gemini-3.5-flash-lite` | OK | 1236 |
| 8 | Produk apa yang paling laku bulan Oktober 2026? | Gemini | `gemini-3.5-flash-lite` | OK | 1036 |
| 9 | Berapa persen pesanan yang dibatalkan bulan November 2026? | Gemini | `gemini-3.5-flash-lite` | OK | 652 |
| 10 | Berapa total biaya platform bulan Oktober 2026? | Gemini | `gemini-3.5-flash-lite` | OK | 1204 |
| 11 | Berapa dana yang belum cair di TikTok Shop? | Gemini | `gemini-3.5-flash-lite` | OK | 714 |
| 12 | Berapa laba bersih bulan Oktober 2026? | Gemini | `gemini-3.5-flash-lite` | OK | 794 |

## [Dattio AI (DeepSeek)] Berapa penjualan bulan November 2026?

- Model: `deepseek-v4-pro` | Provider: `primary` | Latensi: 38269 ms
- Intent: `tanya_penjualan` | Route: `rag_penjualan`

Penjualan November 2026 (periode 1-20 November 2026, data belum lengkap) mencatat:

- Revenue (penjualan bersih): **Rp62.126.603** dari **365 pesanan aktif** dan **544 unit terjual**
- GMV kotor: **Rp102.700.000**, dengan total diskon **Rp40.573.397**
- AOV: **Rp170.209,87**; revenue per pcs: **Rp114.203,31**

Angka tersebut baru mencakup hingga 20 November 2026 sehingga belum mewakili seluruh bulan.

## [Dattio AI (DeepSeek)] Produk apa yang paling laku bulan Oktober 2026?

- Model: `deepseek-v4-pro` | Provider: `primary` | Latensi: 2437 ms
- Intent: `tanya_penjualan` | Route: `rag_penjualan`

Produk paling laku pada Oktober 2026 adalah **Martanda Rentesan · Kemeja**, dengan revenue **Rp58.364.318** dari **484 unit** terjual. Data Oktober 2026 lengkap untuk periode 1-31 Oktober 2026.

## [Dattio AI (DeepSeek)] Berapa persen pesanan yang dibatalkan bulan November 2026?

- Model: `deepseek-v4-pro` | Provider: `primary` | Latensi: 2127 ms
- Intent: `tanya_pesanan` | Route: `rag_pesanan`

Tingkat pembatalan pesanan November 2026 sebesar **15,31%**, yaitu **66 pesanan dibatalkan** dari **431 total pesanan**. Angka ini untuk periode 1-20 November 2026 dan belum mencakup seluruh bulan.

## [Dattio AI (DeepSeek)] Berapa total biaya platform bulan Oktober 2026?

- Model: `deepseek-v4-pro` | Provider: `primary` | Latensi: 2142 ms
- Intent: `tanya_keuangan` | Route: `rag_keuangan`

Total biaya platform Oktober 2026 (periode 1-31 Oktober 2026, data lengkap) adalah **Rp-24.846.190**. Angka ini mencakup komisi Rp-5.216.064, biaya pre-order Rp-309.164, dan ongkos kirim Rp-1.346.720.

## [Dattio AI (DeepSeek)] Berapa dana yang belum cair di TikTok Shop?

- Model: `deepseek-v4-pro` | Provider: `primary` | Latensi: 2225 ms
- Intent: `tanya_keuangan` | Route: `rag_keuangan`

Per **20 November 2026**, dana yang belum cair (unsettled/onhold) di TikTok Shop Batik Gupala tercatat dari **176 transaksi**, dengan estimasi settlement **Rp20.120.989** dan estimasi biaya **Rp-5.694.737**.

## [Dattio AI (DeepSeek)] Berapa laba bersih bulan Oktober 2026?

- Model: `deepseek-v4-pro` | Provider: `primary` | Latensi: 2457 ms
- Intent: `tanya_keuangan` | Route: `rag_keuangan`

Laba bersih Oktober 2026 belum dapat dihitung karena data HPP, laba kotor, laba bersih, biaya iklan, dan pengeluaran operasional belum tersedia pada data toko saat ini. Yang tersedia baru ringkasan pendapatan platform, termasuk settlement/pencairan **Rp85.702.323** dari 665 transaksi, bukan laba bersih.

## [Gemini] Berapa penjualan bulan November 2026?

- Model: `gemini-3.5-flash-lite` | Provider: `fallback` | Latensi: 1236 ms
- Intent: `tanya_penjualan` | Route: `rag_penjualan`

Penjualan bersih (revenue) November 2026 (periode 1-20 November 2026, data belum lengkap dan baru sampai 20 November 2026) adalah **Rp62.126.603** dari 365 pesanan aktif dan 544 unit terjual. 

Berikut adalah ringkasan singkat penjualan November 2026:
* GMV kotor: **Rp102.700.000**
* Total diskon: **Rp40.573.397**
* Rata-rata nilai pesanan (AOV): **Rp170.209,87**
* Revenue per pcs: **Rp114.203,31**

## [Gemini] Produk apa yang paling laku bulan Oktober 2026?

- Model: `gemini-3.5-flash-lite` | Provider: `fallback` | Latensi: 1036 ms
- Intent: `tanya_penjualan` | Route: `rag_penjualan`

Produk dengan penjualan tertinggi pada Oktober 2026 adalah Martanda Rentesan · Kemeja dengan revenue Rp58.364.318 dari 484 unit. 

Berikut rincian produk terlaris lainnya pada periode tersebut:
* Parang Godongan · Kemeja: revenue Rp15.301.138 (132 unit)
* Martanda Rentesan · Hem: revenue Rp7.468.497 (66 unit)
* Parang Godongan · Hem: revenue Rp3.672.076 (33 unit)
* Kusuma Lata · Kemeja: revenue Rp3.536.050 (28 unit)

## [Gemini] Berapa persen pesanan yang dibatalkan bulan November 2026?

- Model: `gemini-3.5-flash-lite` | Provider: `fallback` | Latensi: 652 ms
- Intent: `tanya_pesanan` | Route: `rag_pesanan`

Tingkat pembatalan pesanan untuk bulan November 2026 (periode 1-20 November 2026, data belum lengkap) adalah 15,31%. Dari total 431 pesanan, tercatat 365 pesanan dihitung dan 66 pesanan dibatalkan.

## [Gemini] Berapa total biaya platform bulan Oktober 2026?

- Model: `gemini-3.5-flash-lite` | Provider: `fallback` | Latensi: 1204 ms
- Intent: `tanya_keuangan` | Route: `rag_keuangan`

Total biaya platform Batik Gupala pada Oktober 2026 (periode 1-31 Oktober 2026, data lengkap) tercatat sebesar Rp-24.846.190.

## [Gemini] Berapa dana yang belum cair di TikTok Shop?

- Model: `gemini-3.5-flash-lite` | Provider: `fallback` | Latensi: 714 ms
- Intent: `tanya_keuangan` | Route: `rag_keuangan`

Dana belum cair (unsettled/onhold) di TikTok Shop per 20 November 2026 berasal dari 176 transaksi dengan estimasi settlement Rp20.120.989 dan estimasi biaya Rp-5.694.737. Sementara itu, total penarikan dana yang sudah berhasil tercatat Rp339.367.130 dari 63 penarikan.

## [Gemini] Berapa laba bersih bulan Oktober 2026?

- Model: `gemini-3.5-flash-lite` | Provider: `fallback` | Latensi: 794 ms
- Intent: `tanya_keuangan` | Route: `rag_keuangan`

Maaf, data laba bersih belum tersedia pada data/dashboard Batik Gupala. Yang tercatat untuk Oktober 2026 adalah total pendapatan platform sebesar Rp110.510.513 dan dana settlement/pencairan sebesar Rp85.702.323 dari 665 transaksi (data lengkap periode 1-31 Oktober 2026).
