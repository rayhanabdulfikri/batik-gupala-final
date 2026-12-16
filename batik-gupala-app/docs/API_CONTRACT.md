# API Contract v1 — `/api/v1`

Respons sukses: `{ "status": "success", "data": ... }`
Respons gagal: `{ "status": "fail", "message": "...", "errors": [{ "field": "...", "message": "..." }] }`
Kode: 200/201, 401 (token), 403 (izin), 404, 409 (duplikat), 422 (validasi), 500.
Auth: `Authorization: Bearer <token>`. Rentang tanggal: `from`, `to` (`YYYY-MM-DD`).

## Endpoint
| Metode | Path | Fungsi | Izin |
|---|---|---|---|
| POST | /auth/login | `{email,password}` → `{token,user}` | publik |
| GET | /auth/me | profil | login |
| POST | /auth/logout | akhiri sesi | login |
| POST | /auth/forgot-password | `{email}` | publik |
| PUT | /auth/password | `{currentPassword,newPassword(min 8)}` | login |
| GET | /meta | status data, sumber, notifikasi belum dibaca | login |
| POST | /data/dummy | muat data dummy (hanya dev/demo) | import |
| DELETE | /data | hapus semua data | import |
| GET | /imports | riwayat impor | login |
| POST | /imports | multipart `files[]`, `replaceDummy` → hasil per file (diterima/duplikat/dilewati/ditolak) | import |
| GET | /dashboard/overview | KPI, tren, produk terlaris, perbandingan, aktivitas | login |
| GET | /analytics/compare | `aFrom,aTo,bFrom,bTo` | login |
| GET | /marketing | `from,to,sort` → KPI, peringkat, channel, kampanye | login |
| POST/PUT/DELETE | /campaigns[/:id] | CRUD kampanye iklan | data:write |
| GET | /transactions | `from,to,status,q,page,limit,sort,dir` | login |
| GET | /transactions/:id | detail pesanan | login |
| GET/POST | /products | daftar / tambah | data:write (POST) |
| PUT/DELETE | /products/:id | ubah / hapus | data:write |
| PATCH | /products/:id/cogs | `{cogs}` isi HPP | data:write |
| GET/POST | /expenses | ringkasan / catat biaya manual | data:write (POST) |
| PUT/DELETE | /expenses/:id | ubah / hapus | data:write |
| GET | /reports/profit-loss | laba rugi periode | login |
| GET/POST | /reports | riwayat / simpan laporan | login |
| GET/DELETE | /reports/:id | snapshot / hapus | login |
| GET/POST | /insights | riwayat / buat insight Gen AI `{from,to,focus: summary\|product\|ads\|profit}` | login |
| GET | /notifications · POST /notifications/read-all | notifikasi | login |
| GET/PUT | /settings | profil, toko, alert, ambang ROAS | PUT toko: settings:edit |
| GET/POST | /users · PUT/DELETE /users/:id | manajemen pengguna | users:view / users:manage |

## Aturan validasi (Joi)
- Produk: nama min 3, tipe `KMJ|HEM|KAIN`, harga > 0, HPP ≥ 0.
- Biaya: tanggal valid, kategori ∈ {Kemasan, Tenaga pengemasan, Operasional, Peralatan, Lainnya}, keterangan min 3, jumlah ≥ 1000.
- Kampanye: nama, tanggal mulai ≤ selesai, biaya ≥ 0, pendapatan iklan ≥ 0, status ∈ {Aktif, Selesai, Dijeda}.
- Pengaturan: nama min 3, email valid, `lowRoas` 0,5–20.
- Impor: hanya `.csv/.xlsx`; jenis file dikenali dari kolom (lihat `src/utils/tiktokParser.js`).

## Definisi metrik
- Pesanan terhitung: status ≠ "Dibatalkan".
- Omzet = Σ(Before Discount − Seller Discount) − Σ(Before Discount − Platform Discount) untuk batal/retur. Revenue = Omzet − total biaya platform. Unit = Σ(qty − qty retur). Revenue/pcs = revenue ÷ unit.
- Laba bersih = revenue − HPP − biaya iklan − biaya manual.
- ROAS = pendapatan iklan ÷ biaya iklan (kosong jika biaya iklan 0).
- Perbandingan: satu bulan penuh vs bulan sebelumnya; selain itu vs rentang sama panjang sebelumnya.
- Kelompok biaya platform: komisi, afiliasi, layanan, ongkir, pajak, lainnya (rekonsiliasi dengan "Total Biaya").

## Gen AI & Data Science
BE memanggil layanan Gen AI/DS (kunci API hanya di server), menyimpan setiap hasil ke tabel `insights`, dan mengembalikan `{id,createdAt,by,focus,title,summary,bullets[]}`. Kegagalan layanan → 502 dengan pesan yang dapat ditampilkan ke pengguna.
