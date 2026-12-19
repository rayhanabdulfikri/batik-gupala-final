# API Contract v1 — `/api/v1`

Respons sukses: `{ "status": "success", "data": ... }`
Respons gagal: `{ "status": "fail", "code": "...", "message": "...", "errors": [{ "field": "...", "message": "..." }] }`
Kode: 200/201, 400/422 (validasi), 401 (token/secret), 403 (izin), 404, 409 (duplikat), 429 (rate limit/kuota), 500, 502/503 (layanan AI gangguan/tidak tersedia), 504 (timeout). Rentang tanggal: `from`, `to` (`YYYY-MM-DD`).
Auth: `Authorization: Bearer <token>` untuk pengguna; antar-layanan memakai header `X-Internal-Key`.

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
| POST | /chat | asisten bisnis Gen AI `{text}` → jawaban, intent, route, sumber (dipanggil widget chat pop-up login-only lewat Express) | login |
| GET | /chat/history | riwayat percakapan asisten dari database | login |
| POST | /intent | klasifikasi intent pertanyaan bisnis `{text}` (5 kelas) | login |
| POST | /sentiment | klasifikasi sentimen ulasan `{text}` (positif/negatif) | login |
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

Kontrak ini disepakati bersama tim Full-stack sebelum pengembangan layanan Gen AI (`batik-gupala-ai/`). Layanan Gen AI adalah layanan FastAPI terpisah; **Front-End tidak pernah memanggil layanan Gen AI secara langsung** dan tidak menyimpan API key LLM. Semua permintaan melewati Back-End Express (`/api/v1/*`).

### Arsitektur pemanggilan

```
Front-End (widget chat pop-up login-only) -> Express /api/v1/chat -> FastAPI (AI_SERVICE_URL) -> LLM + RAG + model lokal
                                               |
                                               v
                                      PostgreSQL (chat_log, insights, ai_knowledge_chunk)
```

Asisten ini adalah **asisten bisnis internal untuk pemilik/pengguna dashboard yang sudah login** dan hanya menjawab pertanyaan seputar data bisnis Batik Gupala (produk, penjualan, pesanan, keuangan) — bukan chatbot pelanggan.

- Base URL layanan AI: `AI_SERVICE_URL` (default `http://localhost:8000`).
- Autentikasi antar-layanan: header `X-Internal-Key: <AI_SERVICE_KEY>` (kunci hanya di env server Express & AI).
- Dokumentasi coba-coba model: Swagger `GET {AI_SERVICE_URL}/docs` dan OpenAPI `GET {AI_SERVICE_URL}/openapi.json`.
- Demo widget lokal: `GET {AI_SERVICE_URL}/chat-ui` (pop-up di pojok kanan bawah, memanggil `/chat`; hanya untuk development, bukan halaman produksi).
- Respons layanan AI memakai amplop yang sama (`status`, `data` / `status`, `code`, `message`, `errors`) sehingga Express dapat meneruskan `message` ke pengguna.
- Timeout yang disarankan di Express: **60 detik** untuk `/chat` dan `/insights`. Layanan AI punya timeout LLM internal 25 detik, tetapi request pertama setelah container restart bisa lebih lama (cold start: memuat model embedding + panggilan LLM pertama; terukur 40,8 detik pada uji lokal, request berikutnya ±3 detik). Sebaiknya juga lakukan warm-up `GET /health` + satu `/chat` ringan setelah deploy.

### Endpoint internal layanan AI

| Metode | Path | Request | Data respons utama |
|---|---|---|---|
| GET | `/health` | - | status komponen: model intent/sentimen, RAG, LLM |
| POST | `/intent` | `{ "text": "..." }` (2–1000 karakter) | `intent`, `confidence`, `scores`, `model`, `config` |
| POST | `/sentiment` | `{ "text": "..." }` (2–2000 karakter) | `label` (`positif`/`negatif`), `confidence`, `scores`, `model`, `datasetLabel` |
| POST | `/chat` | `{ "text": "...", "top_k": 4 (opsional), "model": "auto\|dattio\|gemini" (opsional) }` | `logId`, `intent`, `confidence`, `intentScores`, `route`, `answer`, `sources[]`, `model`, `modelMode`, `provider`, `degraded`, `latencyMs`, `notice?` |
| POST | `/insights` | `{ "from": "YYYY-MM-DD", "to": "YYYY-MM-DD", "focus": "summary\|product\|ads\|profit", "metrics": { ... } }` | `id`, `createdAt`, `focus`, `title`, `summary`, `bullets[]`, `model`, `provider` |
| GET | `/history/chat?limit=20` | - | daftar log chat internal layanan AI |
| GET | `/history/insights?limit=20` | - | daftar log insight internal layanan AI |

#### Contoh `POST /chat` (dipanggil Express ke layanan AI)

Request:
```json
{ "text": "Berapa penjualan bulan November 2026?", "model": "auto" }
```

`model` opsional untuk uji perbandingan penyedia: `auto` (default, DeepSeek Dattio lalu Gemini sebagai cadangan), `dattio`/`deepseek` (hanya Dattio AI `deepseek-v4-pro`), atau `gemini` (hanya `gemini-3.5-flash-lite`). Respons menyertakan `model` aktual dan `modelMode`.

Respons sukses:
```json
{
  "status": "success",
  "data": {
    "logId": 12,
    "intent": "tanya_penjualan",
    "confidence": 0.91,
    "intentScores": { "tanya_penjualan": 0.91, "tanya_pesanan": 0.03 },
    "route": "rag_penjualan",
    "answer": "Penjualan November 2026 (periode 1-20 November 2026, data belum lengkap) mencatat revenue Rp62.126.603 dari 365 pesanan aktif dan 544 unit terjual. Angka ini belum mencakup seluruh bulan karena data baru tersedia sampai 20 November 2026.",
    "sources": [{ "id": "bisnis-penjualan-2026-11", "title": "Ringkasan penjualan November 2026", "source": "seed-tiktok.json (data demo ekspor TikTok Shop @batikgupala)", "score": 0.83 }],
    "model": "deepseek-v4-pro",
    "modelMode": "auto",
    "provider": "primary",
    "degraded": false,
    "latencyMs": 1840
  }
}
```

Routing intent:

| Intent | Route | Perilaku |
|---|---|---|
| `tanya_produk` | `rag_produk` | RAG katalog produk (harga, ukuran, motif, jenis) |
| `tanya_penjualan` | `rag_penjualan` | RAG ringkasan penjualan (revenue, unit, AOV, produk/motif terlaris) |
| `tanya_pesanan` | `rag_pesanan` | RAG ringkasan pesanan (jumlah, pembatalan, status, provinsi, kanal, pembayaran, ekspedisi) |
| `tanya_keuangan` | `rag_keuangan` | RAG ringkasan keuangan/earnings, saldo, penarikan, piutang |
| `di_luar_konteks` | `tolak_di_luar_konteks` | Tolak sopan tanpa memanggil LLM, `sources: []` |

Catatan data: data demo mencakup 1 Oktober–20 November 2026; November 2026 belum lengkap (sampai 20 November). HPP, laba bersih, biaya iklan, dan data bulan lain belum tersedia, sehingga asisten menyatakan "belum tersedia" dan tidak mengarang angka.

Catatan mode tanpa API key: bila `LLM_API_KEY` kosong dan `ALLOW_EXTRACTIVE_FALLBACK=true`, `/chat` tetap menjawab dari konteks RAG dengan `model: "extractive-fallback"`, `degraded: true`, dan `notice` penjelas. `/insights` mengembalikan `503 ai_not_configured`.

#### Contoh `POST /insights` (sudah disepakati sebelumnya)

Express menghitung angka dari dashboard lalu mengirim `metrics`; model hanya menarasikan dan tidak boleh mengarang angka. Request: `{from, to, focus, metrics}`. Respons data: `{id, createdAt, focus, title, summary, bullets[]}`. Bentuk ini kompatibel dengan `{id,createdAt,by,focus,title,summary,bullets[]}` di mana `by` diisi Express dari sesi pengguna.

### Kode error layanan AI (dan pesan siap tampil)

| HTTP | `code` | Kapan | `message` (Bahasa Indonesia) |
|---|---|---|---|
| 422 | `validation_error` | Body kosong, `text` terlalu pendek/panjang, tipe salah | `Input tidak valid. Periksa kembali data yang dikirim.` + `errors[]` |
| 401 | `unauthorized` | `X-Internal-Key` salah/kosong saat `AI_SERVICE_KEY` diisi | `Akses layanan AI ditolak: header X-Internal-Key tidak valid.` |
| 503 | `model_not_ready` | Artefak model intent/sentimen belum ditraining | `<Model> belum tersedia. Jalankan ...` |
| 503 | `ai_not_configured` | `LLM_API_KEY` (dan fallback) kosong | `Layanan model generatif belum dikonfigurasi...` |
| 503 | `ai_quota_exceeded` | Kuota LLM habis / HTTP 429 dari penyedia | `Layanan AI sedang mencapai batas kuota. Silakan coba lagi beberapa saat lagi.` |
| 502 | `ai_upstream_error` | Penyedia LLM error / tidak dapat dihubungi | `Layanan AI sedang mengalami gangguan. Silakan coba lagi beberapa saat lagi.` |
| 502 | `ai_auth_error` | API key LLM ditolak penyedia (401/403) | `Konfigurasi API layanan AI tidak valid. Hubungi pengelola layanan.` |
| 502 | `ai_invalid_response` | Respons LLM bukan JSON valid (khusus insight) / format tak dikenal | `Model AI mengembalikan format yang tidak valid. Silakan coba lagi.` |
| 504 | `ai_timeout` | LLM melewati batas waktu | `Layanan AI terlalu lama merespons. Silakan coba lagi.` |
| 500 | `internal_error` | Kesalahan tak terduga | `Terjadi kesalahan pada layanan AI. Silakan coba lagi beberapa saat lagi.` |

Jika Express tidak dapat menghubungi layanan AI (koneksi ditolak/timeout jaringan), Express mengembalikan `504` (`AI_TIMEOUT`) atau `502` (`AI_UNAVAILABLE`) dengan pesan yang sama ramahnya. Bila penyedia mengembalikan `429`, layanan AI memetakannya ke `503 ai_quota_exceeded` (sudah termasuk percobaan model cadangan).

### Vector DB RAG (PostgreSQL + pgvector)

Layanan AI memakai database PostgreSQL yang sama (`DATABASE_URL`), bukan vector store terpisah. Saat `python -m app.rag.ingest` dijalankan, layanan membuat/mengisi ulang tabel `ai_knowledge_chunk` (idempoten, 42 dokumen → 46 chunk, dimensi 384 sesuai `intfloat/multilingual-e5-small`):

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS ai_knowledge_chunk (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  chunk_id    text NOT NULL UNIQUE,
  doc_id      text NOT NULL,
  title       text NOT NULL,
  source      text NOT NULL,
  topic       text NOT NULL DEFAULT 'umum',
  chunk_index integer NOT NULL DEFAULT 0,
  content     text NOT NULL,
  embedding   vector(384) NOT NULL,   -- 384 = dimensi model embedding; hashing fallback juga 384
  ingested_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_knowledge_chunk_doc_id_idx ON ai_knowledge_chunk (doc_id);
```

- Query retrieval memakai jarak cosine pgvector: `1 - (embedding <=> $query_vector)`; hasil `GET /health` melaporkan `components.rag = {engine: "pgvector", table: "ai_knowledge_chunk", documents: 42}`.
- Tabel ini berisi **basis pengetahuan bisnis internal** (`gupala_kb.json`): ringkasan penjualan/pesanan/keuangan per bulan, saldo & penarikan dana, definisi metrik & batasan data, serta katalog produk demo. Karena asisten hanya untuk pengguna dashboard yang login, tabel ini tidak boleh diakses langsung oleh publik; HPP dan laba bersih tetap belum ada di data demo.
- Tabel `file_csv`/`csv_chunk` (`vector(1536)`) di `schema.sql` adalah skema terpisah untuk fitur unggah CSV milik Back-End; tidak dicampur dengan `ai_knowledge_chunk`.
- Bila `DATABASE_URL` kosong atau PostgreSQL mati, retriever AI otomatis memakai fallback pencarian kata kunci dari `data/knowledge/gupala_kb.json` dan `GET /health` melaporkan `engine: "local-keyword-fallback"`.

### Penyimpanan riwayat (kewajiban Back-End)

Layanan AI menyimpan log internal (SQLite `data/history/ai_history.db`) agar dapat berdiri sendiri, namun **riwayat yang ditampilkan ke pengguna wajib tersimpan di PostgreSQL melalui Express**:

- `insights`: sudah ada di `schema.sql`; Express menyimpan/meneruskan hasil `/insights` (kolom `by` dari sesi).
- `chat_log` (tabel baru yang perlu dibuat Express):

```sql
CREATE TABLE IF NOT EXISTS chat_log (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id BIGINT NULL REFERENCES "user"(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'web',        -- web (widget pop-up login-only)
  question TEXT NOT NULL,
  intent TEXT NOT NULL,                       -- tanya_produk | tanya_penjualan | tanya_pesanan | tanya_keuangan | di_luar_konteks
  confidence NUMERIC(5,4) NULL,
  route TEXT NULL,
  answer TEXT NOT NULL,
  sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  model TEXT NULL,
  provider TEXT NULL,
  degraded BOOLEAN NOT NULL DEFAULT false,
  latency_ms INTEGER NULL,
  ai_log_id INTEGER NULL                      -- logId dari layanan AI
);
```

- `GET /api/v1/chat/history` membaca `chat_log` milik pengguna/peran yang berhak, bukan langsung dari SQLite layanan AI.

### Integrasi kanal UMKM

Kanal rilis ini adalah **widget chat pop-up di Front-End** (tombol mengambang di kanan bawah) yang hanya tampil untuk pengguna dashboard yang sudah login.

Alur widget pop-up:
1. Pengguna mengetik pertanyaan bisnis (2–1000 karakter) di panel chat pop-up, misalnya "Berapa penjualan bulan November?".
2. Front-End memanggil `POST /api/v1/chat` milik Express (bukan langsung ke `localhost:8000`), menyertakan sesi/pengguna bila ada. Express mewajibkan sesi login lalu meneruskan `{ "text": "..." }` ke `POST {AI_SERVICE_URL}/chat` dengan header `X-Internal-Key`.
3. Express menyimpan pertanyaan, jawaban, `intent`, `route`, `sources`, dan `logId` ke PostgreSQL `chat_log` (`channel = 'web'`, `user_id` dari sesi), lalu mengembalikan data ke widget.
4. Widget menampilkan `answer`; `sources` dapat ditampilkan sebagai tautan/referensi kecil. Bila respons error (422/502/503/504), tampilkan `message` dari kontrak ini, bukan error teknis.
5. Riwayat percakapan widget diambil dari `GET /api/v1/chat/history` (dibaca dari `chat_log`), bukan dari SQLite layanan AI.

Catatan keamanan & perilaku widget:
- Chat layanan AI bersifat **stateless per pesan** (belum ada memori multi-turn). Jika nanti widget butuh pertanyaan lanjutan yang merujuk jawaban sebelumnya, Express dapat menggabungkan konteks singkat ke `text` atau kontrak ditambah field riwayat.
- Widget hanya tampil untuk **pengguna dashboard yang sudah login**; `POST /api/v1/chat` tetap wajib sesi login (sesuai tabel endpoint di atas) dan `chat_log.user_id` diisi dari sesi pengguna. Express tetap disarankan memberi rate limit per pengguna.
- Jangan menaruh `AI_SERVICE_KEY`, `LLM_API_KEY`, atau URL internal layanan AI di kode Front-End.

### Kesalahan yang sudah ditangani & pesan untuk pengguna

- Input tidak valid (terlalu pendek/kosong/terlalu panjang): `422 validation_error`, pesan jelas per field.
- API lambat/timeout: `504 ai_timeout`, pengguna diminta mencoba lagi; Express sebaiknya tidak menggantung lebih dari 60 detik (termasuk saat cold start).
- Kuota model habis: `503 ai_quota_exceeded`; layanan AI otomatis mencoba model cadangan lebih dulu. Bila semua habis, pengguna melihat pesan kuota (bukan error teknis).
- Layanan AI belum dikonfigurasi: `/chat` memakai mode ekstraktif (bila diizinkan) atau pesan konfigurasi; `/insights` mengembalikan `503 ai_not_configured`.
