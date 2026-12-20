# Batik Gupala AI — Layanan Gen AI

Layanan **Gen AI** untuk UMKM Batik Gupala (tim `a26-cs152`, Asah 2026). Layanan ini adalah **asisten bisnis internal untuk pemilik dan pengguna dashboard yang sudah login**: klasifikasi intent pertanyaan bisnis, chatbot yang menjawab dari **data live PostgreSQL** lewat **text-to-SQL read-only** + RAG pgvector, AI Insight generatif, pipeline analisis sentimen (saat ini demo karena tidak ada data ulasan), serta riwayat percakapan per sesi. Kanal rilis ini adalah **widget chat mengambang di Front-End** yang hanya tampil untuk pengguna login. Semua fitur diakses lewat REST API (FastAPI) dan dipanggil oleh Back-End Express atau widget lewat proxy Vite; **Front-End tidak menyimpan API key LLM**.

- **Swagger / coba API:** `http://localhost:8000/docs`
- **OpenAPI JSON:** `http://localhost:8000/openapi.json`
- **Kontrak API bersama Full-stack:** [`../batik-gupala-app/docs/API_CONTRACT.md`](../batik-gupala-app/docs/API_CONTRACT.md)

---

## 1. Latar Belakang & Pernyataan Masalah

Batik Gupala adalah UMKM batik yang menjual Kemeja Batik, Hem Batik, dan Kain Batik melalui TikTok Shop `@gupalastore`. Pemilik sudah memiliki dashboard berisi data transaksi/ekspor TikTok Shop, tetapi:

1. **Pemilik harus membaca angka manual di banyak halaman dashboard** untuk menjawab pertanyaan sederhana seperti "Berapa penjualan bulan November?" atau "Produk apa yang paling laku bulan Oktober?".
2. **Data bisnis tersebar** di pesanan, earnings, produk, dan saldo/penarikan, sehingga pemilik sulit melihat ringkasan operasional dan keuangan dengan cepat.
3. **Data penjualan sudah dihitung dashboard, tetapi narasi insight masih berupa aturan tetap** (bukan model generatif) dan belum ada riwayat AI.
4. **Ulasan pelanggan belum dianalisis otomatis** untuk memisahkan sentimen positif dan negatif.
5. **Pemilik membutuhkan asisten yang tahu batas**: hanya menjawab seputar bisnis Batik Gupala, menolak pertanyaan di luar konteks dengan sopan, dan tidak mengarang angka yang tidak ada di data.

Layanan ini menjawab masalah tersebut dengan model intent + sentimen yang dilatih dari data Batik Gupala, RAG berbasis PostgreSQL + pgvector atas **basis pengetahuan bisnis internal**, **text-to-SQL read-only** untuk angka live dari database toko, model generatif lewat API berbayar (Gemini utama, Dattio AI cadangan), prompt terstruktur, serta API yang siap diintegrasikan. Asisten **bukan** untuk menjawab keluhan pelanggan dan tidak diakses pelanggan.

---

## 2. Peta Kebutuhan Quest Gen AI

| Kebutuhan | Implementasi di repositori ini | Bukti |
|---|---|---|
| Main: pernyataan masalah | Bagian 1 README ini | `README-AI.md` |
| Main: model disesuaikan dengan data tim DS | Intent dilatih dari kosakata data TikTok Shop Batik Gupala (motif, produk, ukuran, provinsi, ekspedisi, pembayaran, metrik penjualan/pesanan/keuangan) | `training/generate_intent_dataset.py` |
| Main: pipeline preprocessing | Normalisasi teks, lowercase, hapus URL/email/simbol, normalisasi slang, TF-IDF | `app/preprocessing.py`, `training/*.py` |
| Main: sitasi data & library | Bagian 4 dan Referensi | `README-AI.md` |
| Main: fitur generatif dengan API proprietary | `/chat` (text-to-SQL + RAG + LLM) dan `/insights` (narasi metrik) memakai Google Gemini (utama) dan Dattio AI (cadangan), keduanya lewat protokol OpenAI-compatible | `app/llm.py`, `app/chat.py`, `app/text_to_sql.py`, `app/insights.py` |
| Main: perbandingan ≥2 model/konfigurasi + alasan | 4 konfigurasi model intent dan 4 konfigurasi sentimen dibandingkan dengan Macro F1 & Weighted F1 | Bagian 8–9, `reports/intent_experiments.md` |
| Main: REST API (FastAPI) | FastAPI + Swagger `/docs` | `app/main.py` |
| Side: cek keseimbangan kelas & penanganan | Rasio 1,36x (di bawah ambang 1,5x); `class_weight="balanced"` + augmentasi hanya di train tetap tersedia dan diuji | Bagian 7 |
| Side: teknik peningkatan performa | Hyperparameter tuning `C`, augmentasi sinonim/typo, perbandingan TF-IDF kata vs karakter | Bagian 8 |
| Side: uji tersisih dengan metrik tepat | Split stratified 70/15/15; Macro F1, Weighted F1, confusion matrix | Bagian 8–9 |
| Side: model komplementer ≥2 kelas | Model sentimen `positif`/`negatif` + endpoint `/sentiment` | Bagian 9 |
| Side: RAG (model generatif, embedding, vector DB) | Gemini (utama) / Dattio AI (cadangan) + `intfloat/multilingual-e5-small` + PostgreSQL/pgvector (tabel `ai_knowledge_chunk`) + text-to-SQL read-only untuk data live | Bagian 10 |
| Side: intent classifier ≥4 intent + routing | 5 intent (4 bisnis + luar konteks), routing ke RAG per topik/tolak | Bagian 6, 11 |
| Side: prompt terstruktur + few-shot + gaya bahasa | System prompt bisnis internal, 3 contoh few-shot, aturan anti-halusinasi & penolakan | `app/prompts/chat.py` |
| Side: menolak pertanyaan luar konteks & uji ≥10 | 15 pertanyaan diuji, 15/15 lulus | Bagian 12, `reports/oos_test_results.md` |
| Side: integrasi kanal UMKM | Widget chat pop-up login-only di Front-End → Express `/api/v1/chat` → layanan AI `POST /chat` | Bagian 14 |
| Side: penanganan input invalid & kegagalan layanan AI | Validasi 422, timeout 504, kuota 503, fallback model, pesan jelas | Bagian 13 |
| Side: API docs yang bisa dicoba | Swagger `/docs`, contoh `curl`, koleksi alur di README | Bagian 5, 13 |
| Bonus: SLM open-source lokal | Adapter OpenAI-compatible sama dapat diarahkan ke Ollama | Bagian 16 |

---

## 3. Arsitektur

```
┌──────────────────────────────┐
│  Front-End (React)           │  widget chat / proxy Vite /ai/*
│  Widget chat (login-only)    │
│  (AI Insight Card dihapus)   │
└──────────────┬───────────────┘
               │
┌──────────────▼───────────────┐
│ Back-End Express             │  data toko & laporan keuangan
│ /api/v1/*                    │  (sumber angka resmi dashboard)
│ PostgreSQL: pesanan,         │
│ item_pesanan, income_detail, │
│ onhold_unsettled, dll.       │
└──────────────┬───────────────┘
               │
┌──────────────▼───────────────────────────────────────────────────────┐
│                    batik-gupala-ai (FastAPI)                         │
│                                                                      │
│  POST /chat                                                          │
│    teks ──► Model Intent (TF-IDF char + LinearSVC)                   │
│              │  (+ guard kata kunci bisnis bila classifier ragu)     │
│              ├─ di_luar_konteks ──► pesan penolakan (tanpa LLM)      │
│              └─ 4 intent bisnis ──► Text-to-SQL read-only            │
│                                      │ LLM menyusun 1 query SELECT    │
│                                      │ → validasi (allowlist tabel,   │
│                                      │   tanpa DDL/DML/komentar)      │
│                                      │ → eksekusi read-only + timeout │
│                                      │ → gagal: fallback query        │
│                                      │   deterministik (business_data)│
│                                      ├─► Retriever RAG               │
│                                      │   pgvector + e5-small          │
│                                      │   (katalog/FAQ statis)         │
│                                      ▼                               │
│                              Prompt terstruktur + few-shot           │
│                              + memori 3 giliran sesi                 │
│                                      │                               │
│                                      ▼                               │
│              LLM (Gemini utama → fallback Dattio deepseek-v4-pro)    │
│                                      │                               │
│                                      ▼                               │
│                    Jawaban + sumber + log SQLite (per sesi)          │
│                                                                      │
│  POST /insights  ──► prompt analis ──► LLM ──► JSON {title,summary}  │
│  POST /intent    ──► model intent                                    │
│  POST /sentiment ──► model sentimen (TF-IDF + LinearSVC)             │
│  GET  /health    ──► status komponen                                 │
└──────────────────────────────────────────────────────────────────────┘
```

Prinsip keamanan & isolasi:

- API key LLM dan kunci internal hanya ada di environment server layanan AI/Express.
- Front-End memanggil layanan AI lewat proxy Vite `/ai/*` (development) atau `VITE_AI_API_URL` (produksi); widget chat hanya tampil setelah login.
- Fakta bisnis diambil langsung dari PostgreSQL toko saat pertanyaan masuk. LLM menulis satu query `SELECT` yang divalidasi ketat (allowlist tabel, hanya `SELECT`/`WITH`, tanpa DDL/DML/komentar, `LIMIT 100`) dan dijalankan di koneksi read-only dengan `statement_timeout` (`app/text_to_sql.py`). Bila gagal, layanan kembali ke query deterministik di `app/business_data.py`. Angka omzet/biaya admin/revenue memakai definisi yang sama dengan Laporan Keuangan (`batik-gupala-api/src/lib/reports/financial.js`).
- Jika `AI_SERVICE_KEY` diisi, semua endpoint model/chat/riwayat wajib header `X-Internal-Key` (kecuali `/health` dan `/docs`).
- Jika `LLM_API_KEY` kosong dan `ALLOW_EXTRACTIVE_FALLBACK=true`, `/chat` tetap dapat didemokan dengan jawaban ekstraktif dari konteks RAG (ditandai `degraded: true`).

---

## 4. Sumber Data & Sitasi

### 4.1 Data proyek

| Data | Lokasi asal | Pemakaian | Catatan |
|---|---|---|---|
| Ekspor demo TikTok Shop `@gupalastore` (1.394 pesanan, 1.177 earnings, 82 ringkasan biaya, 63 penarikan, 176 belum settle, periode 1 Okt–20 Nov 2026) | `batik-gupala-app/src/dummy/seed-tiktok.json` (lihat README utama bagian 16) | Kosakata dataset intent; korpus katalog produk; **ringkasan metrik bisnis per bulan** (`data/reference/business_snapshot.json`) | Data demo tanpa identitas pembeli; bukan data sensitif |
| File sampel ekspor TikTok Shop | `batik-gupala-api/postman/sampel/` (`semua_pesanan.xlsx`, `pendapatan.xlsx`, `product_list.xlsx`, `invoice_iklan.csv`, dll.) | Verifikasi istilah status pesanan, biaya platform, pembayaran | Dipakai saat eksplorasi awal |
| Daftar motif & jenis produk | `batik-gupala-app/src/utils/normalizers.js`, `src/utils/constants.js` | Kosakata motif/tipe produk | Sumber istilah resmi toko |
| Data pesanan bersih tim DS (`Semua_Pesanan_Clean_2026-11-20_v2.xlsx`, sheet `OrderSKUList`, 1.394 baris / 1.110 pesanan / 141 SKU, 1 Okt–20 Nov 2026) | Disalin ke `data/raw/` (tidak di-commit; file asli tetap di folder tim DS) | Sumber harga normal & harga setelah diskon, ukuran, jumlah terjual per SKU untuk master produk | `SKU Unit Original Price` = harga normal; `SKU Subtotal After Discount / Quantity` = harga setelah diskon; **bukan** `Order Amount` (tidak konsisten di 1.271/1.394 baris) |
| Data produk bersih tim DS (`product_list_cleaned.xlsx`, sheet `Cleaned`, 132 produk, 125 kolom, 1 Jul–6 Des 2026) | Disalin ke `data/raw/` (tidak di-commit) | Daftar produk, jenis, motif, GMV, pesanan, produk terjual | Tidak berisi harga, stok, bahan, deskripsi, foto, maupun HPP |
| Data keuangan/iklan/onhold tim DS (`income_CLEAN_GABUNGAN.xlsx`, `Invoice_Iklan_TikTok_Clean.xlsx`, `Onhold_Unsettled_Cleaned_2026-10-01_to_2026-11-20.xlsx`) | Folder tim DS (diaudit, tidak disalin ke repo) | Audit kualitas data & pemahaman konteks bisnis | Tidak dipakai melatih model Gen AI; 6 ID income duplikat adalah pasangan refund (harus dijumlahkan, bukan di-dedup) |
| Q&A AI business assistant (milik pemilik) | Dikonfirmasi tim berisi pertanyaan **pemilik** seputar penjualan/keuangan | Menjadi acuan kebutuhan asisten bisnis internal; tidak disalin ke repo dan tidak dipakai melatih sentimen | Bersifat internal; dapat memuat data sensitif seperti HPP/margin |
| Dataset sentimen internal tim DS | **Tidak tersedia** — seluruh file DS tidak memiliki teks ulasan pelanggan (dikonfirmasi tim) | Tidak ada data asli untuk melatih model sentimen | Pipeline tetap disiapkan; saat ini hanya memakai data contoh berlabel jelas |
| Dataset contoh sentimen | `data/samples/sentiment_sample.csv` (dibuat manual oleh tim AI) | **Hanya demo** untuk menguji pipeline training/endpoint | **Bukan** dataset internal DS dan bukan performa final; ditandai `sample_placeholder` di laporan & respons API |

> **Keterbatasan data penting.** Data mentah tim DS berupa tabel transaksi/produk (XLSX), bukan log percakapan atau ulasan pelanggan. Karena itu dataset intent asisten bisnis disusun dari kosakata nyata data DS menggunakan template pertanyaan yang kemudian dilabeli per intent, dan model sentimen hanya memakai data contoh sementara. Keduanya **belum mewakili bahasa pemilik/pelanggan sungguhan**; lihat Bagian 15 untuk rencana penggantian dengan log chat/ulasan asli. Data mentah DS (`data/raw/`) tidak di-commit agar tidak membocorkan data transaksi.

### 4.2 Library & model

| Komponen | Sumber / sitasi |
|---|---|
| Scikit-learn (TF-IDF, LinearSVC, LogisticRegression, metrik) | Pedregosa et al. (2011), *Scikit-learn: Machine Learning in Python*, JMLR 12:2825–2830; Joachims (1998), *Text Categorization with Support Vector Machines* |
| Sentence-Transformers | Reimers & Gurevych (2019), *Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks*, EMNLP |
| Embedding `intfloat/multilingual-e5-small` (384 dimensi) | Wang et al. (2022), *Text Embeddings by Weakly-Supervised Contrastive Pre-training*, arXiv:2212.03533; model card Hugging Face `intfloat/multilingual-e5-small` |
| PostgreSQL + pgvector (vector DB) | PostgreSQL 16 + ekstensi `vector`, <https://github.com/pgvector/pgvector>; driver `psycopg` 3, <https://www.psycopg.org/psycopg3/docs/> |
| FastAPI + Pydantic + Uvicorn | Dokumentasi resmi FastAPI, <https://fastapi.tiangolo.com> |
| RAG (Retrieval-Augmented Generation) | Lewis et al. (2020), *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*, NeurIPS 33 |
| Model generatif proprietary | Google Gemini OpenAI-compatible API (`https://generativelanguage.googleapis.com/v1beta/openai`), model utama `gemini-3.5-flash-lite`; cadangan Dattio AI (`https://api.dattioai.com/v1`) `deepseek-v4-pro` |

---

## 5. Menjalankan Layanan

Prasyarat: Python 3.11–3.14 (diuji pada Python 3.14.7, Windows PowerShell), koneksi internet saat instalasi/unduh model embedding pertama kali, dan PostgreSQL 16 + pgvector yang sudah termigrasi (lihat bagian **Docker** di bawah untuk database di port `5433`).

### 5.1 Menjalankan di lokal (tanpa Docker untuk layanan AI)

```powershell
# 0. Nyalakan database (PostgreSQL 16 + pgvector di port host 5433 + migrasi tabel)
cd "../batik-gupala-api"
docker compose up -d
npm install
npm run migrate up

# 1. Masuk ke folder layanan AI
cd "../batik-gupala-ai"

# 2. Virtual environment
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 3. Salin konfigurasi lalu isi API key + CORS
Copy-Item .env.example .env
notepad .env
#   - LLM_API_KEY=<API key Gemini> (tanpa tanda kutip)
#   - LLM_FALLBACK_API_KEY=<API key Dattio AI> (opsional, cadangan)
#   - DATABASE_URL=postgres://postgres:postgres@localhost:5433/batik_gupala
#   - CORS_ORIGINS=http://localhost:5173,http://localhost:4173 (bila dashboard memanggil langsung)

# 4. Bootstrap sekali jalan (dataset intent -> latih model intent & sentimen
#    -> ringkasan bisnis -> korpus pengetahuan -> ingest pgvector):
.\.venv\Scripts\python.exe -m scripts.bootstrap

# 5. Jalankan layanan (auto-reload saat kode berubah)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Buka **<http://localhost:8000/docs>** untuk mencoba endpoint lewat Swagger UI, atau **<http://localhost:8000/chat-ui>** untuk widget chat pop-up lokal di pojok kanan bawah (memanggil `POST /chat` di origin yang sama; hanya untuk demo/development).

Catatan penting saat menjalankan di lokal:

- **Text-to-SQL read-only.** Untuk pertanyaan bisnis, `app/text_to_sql.py` meminta LLM menulis **satu query SELECT** berdasarkan skema tabel yang diizinkan (diambil dari `information_schema`), lalu memvalidasinya: hanya `SELECT`/`WITH`, tanpa DDL/DML, tanpa komentar SQL, tanpa multi-pernyataan, hanya tabel allowlist (`pesanan`, `item_pesanan`, `sku`, `katalog_produk`, `kategori_produk`, `produk`, `income_detail`, `onhold_unsettled`, `snapshot_onhold`, `riwayat_penarikan`, `invoice_iklan`, `kampanye`, `pengaturan_toko`, `ringkasan_pendapatan`), dibungkus `LIMIT 100`. Query dijalankan di koneksi read-only (`default_transaction_read_only=on`, `statement_timeout=8000`). Jika query gagal, dicoba sekali perbaikan dengan pesan error; bila tetap gagal (atau LLM error), `app/chat.py` kembali ke fakta deterministik di `app/business_data.py`.
- **Data live dari database.** `app/business_data.py` tetap dipakai sebagai fallback dan sumber query deterministik: queries langsung ke PostgreSQL (tabel `pesanan`, `item_pesanan`, `sku`, `katalog_produk`, `kategori_produk`, `income_detail`, `onhold_unsettled`) pada setiap pertanyaan `/chat`. Tidak perlu menjalankan ulang `app.rag.ingest` atau bootstrap saat data transaksi baru diimpor — angka penjualan, rincian harian, produk terlaris per tanggal, dan keuangan langsung mengikuti isi database. Bootstrap/ingest hanya diperlukan untuk korpus statis (katalog produk, definisi metrik, FAQ) di `ai_knowledge_chunk`.
- **Definisi metrik sama dengan Laporan Keuangan.** Fakta live memakai rumus `batik-gupala-api/src/lib/reports/financial.js`: **Omzet** = subtotal setelah diskon penjual dikurangi pesanan Dibatalkan dan Return/Refund; **biaya admin platform** = 41 komponen potongan platform per pesanan (snapshot Status Pembayaran terbaru, lalu Detail pesanan `income_detail`, lalu estimasi 18,7%); **Revenue** = Omzet − biaya admin platform. Angka "penjualan bersih" pada ringkasan basis pengetahuan lama setara omzet, bukan revenue. Fakta `income_detail` tetap disajikan sebagai **pencairan dana** (jumlah penyelesaian pembayaran) dan diberi catatan agar tidak tertukar dengan revenue.
- **Dashboard memanggil lewat proxy Vite.** Di mode development, `batik-gupala-app/vite.config.js` mem-proxy `/ai/*` ke `http://127.0.0.1:8000`, jadi CORS tidak diperlukan. Bila memanggil langsung ke `http://localhost:8000`, isi `CORS_ORIGINS` (dipisah koma) dan restart layanan.
- **Sesi chat tersimpan.** Widget mengirim `sessionId` (disimpan di `localStorage` browser). Layanan AI mencatat setiap tanya-jawab ke SQLite `data/history/ai_history.db` (tabel `chat_log`, kolom `session_id`), memulihkan riwayat lewat `GET /history/chat/{session_id}`, dan memakai 3 pasangan tanya-jawab terakhir sebagai memori model agar pertanyaan lanjutan seperti "kalau Oktober?" tetap nyambung. Tombol hapus percakapan di widget memanggil `DELETE /history/chat/{session_id}` lalu membuat sesi baru.
- **Cek cepat:** `curl.exe http://localhost:8000/health` (pastikan `components.rag.engine` = `pgvector`), lalu uji chat:
  `curl.exe -X POST http://localhost:8000/chat -H "Content-Type: application/json" -d '{\"text\":\"tanggal berapa produk terlaris?\",\"sessionId\":\"demo-1\"}'`.

### 5.2 Backup / dump database

Contoh dump database lokal (PostgreSQL 18 `pg_dump` bisa membaca server 16):

```powershell
$env:PGPASSWORD = "postgres"
& "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" -h localhost -p 5433 -U postgres -d batik_gupala `
  --no-owner --no-privileges -f "..\batik-gupala-api\backup\batik_gupala_$(Get-Date -Format yyyy-MM-dd).sql"
```

Restore ke database kosong: `psql -h localhost -p 5433 -U postgres -d batik_gupala -f <file.sql>`. Folder `batik-gupala-api/backup/` berisi data transaksi, jadi jangan di-commit.

Perintah terpisah bila perlu:

| Perintah | Fungsi |
|---|---|
| `python -m training.generate_intent_dataset` | Membuat `data/processed/intent_dataset.csv` |
| `python -m training.train_intent` | Melatih & membandingkan model intent, menulis `reports/intent_experiments.*` dan `data/models/intent_model.joblib` |
| `python -m training.train_sentiment` | Melatih model sentimen, menulis `reports/sentiment_experiments.*` dan `data/models/sentiment_model.joblib` |
| `python -m training.evaluate_manual` | Uji generalisasi manual 25 paraphrase pertanyaan bisnis + 15 OOS, menulis `reports/manual_robustness.*` |
| `python -m scripts.build_business_snapshot` | Menyusun ringkasan metrik bisnis per bulan (`data/reference/business_snapshot.json`) dari `data/reference/seed-tiktok.json` |
| `python -m scripts.build_knowledge_base` | Menyusun `data/knowledge/gupala_kb.json` (42 dokumen: katalog produk + ringkasan bisnis internal) |
| `python -m app.rag.ingest` | Chunking + embedding + ingest ke PostgreSQL/pgvector tabel `ai_knowledge_chunk` (butuh `DATABASE_URL` dan PostgreSQL aktif) |
| `python -m scripts.evaluate_oos` | Menguji 15 pertanyaan luar konteks lewat pipeline `/chat`, menulis `reports/oos_test_results.*` |
| `python -m scripts.compare_models` | Membandingkan jawaban Dattio AI (DeepSeek) vs Gemini pada 6 pertanyaan bisnis yang sama, menulis `reports/model_comparison.*` |
| `python -m scripts.build_master_products` | Menggabungkan `product_list_cleaned.xlsx` + `Semua_Pesanan_Clean_2026-11-20_v2.xlsx` menjadi master produk/SKU, template isian manual, dan laporan kualitas. Letakkan kedua XLSX di `data/raw/` atau berikan `--products <path>` / `--orders <path>` |
| `python -m pytest -q` | Menjalankan test API, widget lokal, pilihan model, pipeline, kegagalan LLM, parser/pencocokan master produk, retriever pgvector/fallback, dan fakta database live (`tests/test_business_data.py`: parsing periode + integrasi PostgreSQL yang dilewati otomatis bila DB tidak tersedia) |

> Restart server setelah menjalankan ulang `ingest` atau training agar artefak baru dimuat.

### Variabel lingkungan penting (`.env`)

| Variabel | Default | Keterangan |
|---|---|---|
| `LLM_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai` | Base URL OpenAI-compatible utama (Gemini) |
| `LLM_API_KEY` | kosong | API key Gemini; jangan commit |
| `LLM_API_KEYS` | kosong | Kunci tambahan untuk model utama, dipisah koma (mis. 10 akun Gemini). Dipakai otomatis saat kunci sebelumnya kena 429/kuota |
| `LLM_KEY_COOLDOWN_SECONDS` | `900` | Lama kunci yang gagal (kuota/auth) dilewati sebelum dicoba lagi |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | Model utama (teks & text-to-SQL) |
| `LLM_FALLBACK_BASE_URL` | `https://api.dattioai.com/v1` | Base URL cadangan (Dattio AI) |
| `LLM_FALLBACK_API_KEY` | kosong | API key Dattio AI (`sk-...`) untuk cadangan |
| `LLM_FALLBACK_API_KEYS` | kosong | Kunci cadangan tambahan, dipisah koma (opsional) |
| `LLM_FALLBACK_MODEL` | `deepseek-v4-pro` | Model cadangan |
| `LLM_TEMPERATURE` / `LLM_MAX_TOKENS` / `LLM_TIMEOUT_SECONDS` | `0.2` / `512` / `25` | Kontrol generasi & timeout. `/chat` memakai anggaran waktu sendiri: SQL 30 dtk, narasi maksimum 40 dtk (total ±80 dtk) agar jawaban tidak menggantung |
| `LLM_REASONING_EFFORT` | kosong | Opsional untuk Gemini 3.x (`none`/`minimal`/`low`/`medium`/`high`). Kosong = tidak dikirim. Lihat catatan thinking token di §10.1 |
| `AI_SERVICE_KEY` | kosong | Bila diisi, aktifkan header `X-Internal-Key` |
| `DATABASE_URL` | kosong di `.env.example` (contoh `postgres://postgres:postgres@localhost:5433/batik_gupala`) | Database PostgreSQL + pgvector untuk tabel RAG `ai_knowledge_chunk`; wajib diisi saat ingest/query pgvector (tanpa itu retriever memakai fallback kata kunci lokal) |
| `EMBEDDING_BACKEND` | `auto` | `auto` = sentence-transformers lalu hashing; bisa `hashing` untuk offline |
| `EMBEDDING_MODEL` | `intfloat/multilingual-e5-small` | Model embedding lokal |
| `RAG_TOP_K` | `4` | Jumlah potongan konteks RAG statis (fakta live dari database selalu ditambahkan di depannya) |
| `ALLOW_EXTRACTIVE_FALLBACK` | `true` | Jawaban ekstraktif saat API key LLM belum diisi |
| `CORS_ORIGINS` | kosong | Daftar origin dipisah koma (mis. `http://localhost:5173,http://localhost:4173`) untuk mengizinkan dashboard memanggil layanan AI langsung. Kosongkan bila memakai proxy Vite `/ai` |
| `HISTORY_DB_PATH` | `data/history/ai_history.db` | Lokasi SQLite riwayat chat/insight (termasuk `session_id`) |

### Docker

Prasyarat: PostgreSQL 16 + pgvector sudah berjalan (dari `batik-gupala-api/docker-compose.yml`) dan database `batik_gupala` sudah dimigrasi.

```bash
cd batik-gupala-ai
cp .env.example .env            # isi LLM_API_KEY bila ada; DATABASE_URL memakai localhost:5433 untuk host
# Jangan membungkus nilai dengan tanda kutip di .env (mis. LLM_API_KEY="sk-..."): `docker run --env-file`
# meneruskan tanda kutip apa adanya sehingga API key ditolak penyedia (401/400). Tulis `LLM_API_KEY=sk-...`.

docker build -t batik-gupala-ai .

# Volume menyimpan SQLite riwayat, model, cache Hugging Face, dan korpus.
# Vector DB (tabel ai_knowledge_chunk) disimpan di PostgreSQL, bukan di volume ini.
docker volume create gupala_ai_data

# Di dalam container, localhost bukan host Windows. Pakai host.docker.internal:5433
# (atau attach ke network compose dan pakai host `postgres` port 5432).
$AI_DB = "postgres://postgres:postgres@host.docker.internal:5433/batik_gupala"

# Jalankan sekali (atau setelah dataset/script berubah): generate dataset,
# training model, build korpus, dan ingest ke pgvector.
docker run --rm --env-file .env --add-host=host.docker.internal:host-gateway \
  -e DATABASE_URL=$AI_DB -v gupala_ai_data:/app/data \
  batik-gupala-ai python -m scripts.bootstrap

# Jalankan layanan
docker run -d --name batik-gupala-ai --env-file .env \
  --add-host=host.docker.internal:host-gateway \
  -e DATABASE_URL=$AI_DB -p 8000:8000 -v gupala_ai_data:/app/data \
  batik-gupala-ai
```

Cek: `curl http://localhost:8000/health` (pastikan `components.rag.engine` = `pgvector` bila DB aktif) lalu buka <http://localhost:8000/docs>.

> **Mengganti model/API key.** Environment kontainer dibaca saat `docker create`, jadi perubahan `.env` (mis. menukar model utama/cadangan) memerlukan `docker rm -f batik-gupala-ai` lalu `docker run` ulang dengan perintah di atas. Image yang sudah ada tidak memuat perubahan kode yang hanya di-`docker cp`; setelah membuat ulang kontainer, salin ulang file kode terbaru atau rebuild image (`docker build -t batik-gupala-ai .`).
Dockerfile memasang PyTorch versi CPU lebih dulu supaya image tidak menarik paket CUDA berukuran GB.
Data mentah (`data/raw/`, `data/processed/`, `data/models/`, `data/history/`) tidak masuk ke image;
`data/reference/seed-tiktok.json` ikut agar bootstrap di container tetap punya kosakata demo.
`HF_HOME` diarahkan ke `/app/data/models/huggingface` agar model embedding tersimpan di volume dan tidak diunduh ulang tiap container dibuat.

**Database PostgreSQL (Back-End Express):** jalankan terpisah di `batik-gupala-api`:

```bash
cd ../batik-gupala-api
cp .env.example .env            # isi BETTER_AUTH_SECRET minimal 32 karakter
docker compose up -d            # PostgreSQL 16 + pgvector di port host 5433
npm install
npm run migrate up              # buat 31 tabel + ekstensi vector (sekali saja)
npm run dev                     # Express di http://localhost:3000
```

Satu database dipakai bersama: Express menyimpan data dashboard/auth (+ nanti `chat_log` dan `insight`),
layanan AI menyimpan chunk embedding RAG di tabel `ai_knowledge_chunk` (`vector(384)`). Tabel itu dibuat/dibangun ulang
oleh `python -m app.rag.ingest`; SQL-nya juga dicatat di `API_CONTRACT.md`.
Jangan mencampur database ini dengan paket impor terpisah `gupala_postgres_import_package/` (`gupala_business_hub`).

---

## 6. Taksonomi Intent & Dataset

### 6.1 Lima kelas intent (asisten bisnis internal)

| Intent | Definisi | Contoh | Route |
|---|---|---|---|
| `tanya_produk` | Tanya katalog, harga, ukuran, motif, jenis produk | "Berapa harga kemeja motif Martanda Rentesan?" | `rag_produk` |
| `tanya_penjualan` | Tanya omzet/revenue, unit terjual, produk/motif/jenis/ukuran terlaris, AOV, perbandingan penjualan | "Berapa penjualan bulan November 2026?" | `rag_penjualan` |
| `tanya_pesanan` | Tanya jumlah pesanan, pembatalan, status pesanan, provinsi tujuan, kanal, pembayaran, ekspedisi | "Berapa persen pesanan batal bulan Oktober?" | `rag_pesanan` |
| `tanya_keuangan` | Tanya earnings, biaya platform, komisi, refund, settlement, penarikan dana, piutang, HPP/laba (jika belum ada → jujur tidak tersedia) | "Berapa total biaya platform bulan Oktober?" | `rag_keuangan` |
| `di_luar_konteks` | Di luar topik bisnis Batik Gupala | "Siapa presiden Amerika?" | `tolak_di_luar_konteks` |

> Asisten ini **tidak** melayani pertanyaan/keluhan pelanggan. Pertanyaan seperti cara pesan, ongkir ke pembeli, atau komplain barang rusak tidak termasuk cakupan bisnis internal dan diarahkan untuk ditolak dengan sopan.

### 6.2 Data dictionary dataset intent

File: `data/processed/intent_dataset.csv` (sudah dibersihkan; tidak di-commit karena berada di folder `data/processed/`).

| Kolom | Tipe | Keterangan |
|---|---|---|
| `text` | string | Kalimat pertanyaan bisnis internal berbahasa Indonesia |
| `intent` | kategorikal | Salah satu dari 5 label di atas |
| `source` | kategorikal | `synthetic_from_ds_knowledge` (4 intent bisnis) atau `curated_oos` (luar konteks) |

Ukuran: **1.291 baris** setelah deduplikasi dari 1.300 baris yang dibangkitkan (300 `tanya_produk`, 297 `tanya_penjualan`, 240 `di_luar_konteks`, 234 `tanya_pesanan`, 220 `tanya_keuangan`). Distribusi dibuat agak timpang (tanya produk & penjualan paling sering, keuangan paling jarang) dengan rasio 1,36x sehingga tetap diuji penanganan keseimbangan kelasnya.

### 6.3 Preprocessing pipeline

`app/preprocessing.py` (dipakai di training dan inferensi melalui `FunctionTransformer` di dalam Pipeline scikit-learn):

1. Lowercase.
2. Hapus URL, email, karakter non-alfanumerik, dan spasi berlebih.
3. Ringkas karakter berulang (`"bagusss"` → `"bagus"`).
4. Normalisasi slang Indonesia (`gk`/`gak`/`nggak` → `tidak`, `brp` → `berapa`, `hrg` → `harga`, `ongkir` → `ongkos kirim`, `blm` → `belum`, `sy` → `saya`, dll.).
5. Vektorisasi TF-IDF kata (1,2-gram) atau karakter `char_wb` (2,5-gram) + `sublinear_tf=True`.

Pipeline disimpan bersama model (`joblib`), sehingga preprocessing training dan inference identik dan tidak terjadi kebocoran data.

### 6.4 Split tanpa kebocoran

- Split **stratified 70% train / 15% validasi / 15% test** (`random_state=42`).
- Total: 903 train, 194 validasi, 194 test.
- Deduplikasi teks dilakukan **sebelum** split; augmentasi dan tuning hanya memakai data train.
- Data test disimpan dan **hanya dipakai sekali** untuk evaluasi akhir konfigurasi terpilih.
- Data validasi dipakai untuk memilih konfigurasi, `C`, dan ada/tidaknya augmentasi.

---

## 7. Keseimbangan Kelas & Penanganannya

| Intent | Jumlah | Proporsi |
|---|---|---|
| `tanya_produk` | 300 | 23,2% |
| `tanya_penjualan` | 297 | 23,0% |
| `di_luar_konteks` | 240 | 18,6% |
| `tanya_pesanan` | 234 | 18,1% |
| `tanya_keuangan` | 220 | 17,0% |

- Rasio kelas terbesar/terkecil = **1,36x** → di bawah ambang 1,5x sehingga **tidak terdeteksi tidak seimbang** pada dataset baru ini. Meski begitu, mekanisme penanganan imbalance tetap dipakai dan diuji:
  1. **`class_weight="balanced"`** pada LinearSVC/LogisticRegression tersedia dan dibandingkan dengan konfigurasi tanpa bobot.
  2. **Augmentasi data hanya pada data train**: sinonim, swap karakter (typo), dan penghapusan kata sesekali (1 salinan per baris train → 903 menjadi 1.806 baris) tetap tersedia sebagai opsi.
  3. Evaluasi memakai **Macro F1** (bukan hanya accuracy); precision/recall/F1 per kelas dilaporkan.

---

## 8. Model Intent: Perbandingan, Tuning, Augmentasi, Hasil Uji

### 8.1 Perbandingan konfigurasi pada data validasi (194 baris)

| Konfigurasi | Val Accuracy | Val Macro F1 | Val Weighted F1 | Waktu latih |
|---|---|---|---|---|
| TF-IDF kata (1,2) + LinearSVC, tanpa `class_weight` | 0,9845 | 0,9847 | 0,9845 | 0,161 dtk |
| TF-IDF kata (1,2) + LinearSVC, `class_weight=balanced` | 0,9845 | 0,9847 | 0,9845 | 0,071 dtk |
| TF-IDF kata (1,2) + LogisticRegression, `class_weight=balanced` | 0,9845 | 0,9847 | 0,9845 | 0,320 dtk |
| **TF-IDF `char_wb` (2,5) + LinearSVC, `class_weight=balanced`** | **0,9897** | **0,9899** | **0,9897** | 0,481 dtk |

**Alasan pemilihan:** TF-IDF karakter `char_wb` + LinearSVC dipilih karena Macro F1 validasi tertinggi (0,9899) dan tahan terhadap typo/variasi imbuhan kata khas chat Indonesia, dengan waktu latih tetap <0,5 detik dan model kecil sehingga cocok untuk layanan CPU. LinearSVC juga lebih ringan daripada model transformer dan tidak membutuhkan GPU.

> Catatan: pada data validasi yang berasal dari template yang sama, semua konfigurasi sudah sangat tinggi sehingga selisihnya kecil. Karena itu dilakukan **uji generalisasi manual** (Bagian 8.5) untuk melihat performa pada kalimat yang benar-benar baru.

### 8.2 Hyperparameter tuning (`C` pada LinearSVC balanced, model kata)

| C | Val Accuracy | Val Macro F1 | Val Weighted F1 |
|---|---|---|---|
| 0.25 | 0,9845 | 0,9847 | 0,9845 |
| 0.5 | 0,9845 | 0,9847 | 0,9845 |
| 1.0 | 0,9845 | 0,9847 | 0,9845 |
| 2.0 | 0,9845 | 0,9847 | 0,9845 |
| 4.0 | 0,9845 | 0,9847 | 0,9845 |

**Pengaruh:** seluruh nilai `C` yang diuji stabil pada model kata; peningkatan performa tidak datang dari tuning `C`, melainkan dari representasi karakter (`char_wb`) yang menangani typo dan variasi kata.

### 8.3 Pengaruh augmentasi (hanya train)

| Skenario | Baris train | Val Accuracy | Val Macro F1 | Val Weighted F1 |
|---|---|---|---|---|
| Tanpa augmentasi (`C` terbaik) | 903 | 0,9845 | 0,9847 | 0,9845 |
| Dengan augmentasi 1x per baris train | 1.806 | 0,9845 | 0,9847 | 0,9845 |

**Pengaruh:** augmentasi tidak menaikkan skor validasi (setara) karena sinonim/typo yang dibangkitkan sudah tercakup oleh TF-IDF dan data validasi masih berpola template. Augmentasi tetap dipertahankan di pipeline sebagai opsi (dan tidak dipakai untuk melatih model final karena tidak memberi keuntungan pada validasi). Untuk data percakapan nyata yang lebih bervariasi, augmentasi dan model berbasis transformer (IndoBERT) direkomendasikan untuk dieksplorasi ulang.

### 8.4 Hasil pada data uji tersisih (194 baris)

Model final: **TF-IDF `char_wb` (2,5) + LinearSVC `class_weight=balanced`**

- **Accuracy: 0,9948**
- **Macro F1: 0,9949**
- **Weighted F1: 0,9949**

| Kelas | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| `di_luar_konteks` | 1,0000 | 1,0000 | 1,0000 | 36 |
| `tanya_keuangan` | 1,0000 | 1,0000 | 1,0000 | 33 |
| `tanya_penjualan` | 1,0000 | 0,9778 | 0,9888 | 45 |
| `tanya_pesanan` | 0,9722 | 1,0000 | 0,9859 | 35 |
| `tanya_produk` | 1,0000 | 1,0000 | 1,0000 | 45 |

**Confusion matrix** (baris = aktual, kolom = prediksi; urutan `di_luar_konteks`, `tanya_keuangan`, `tanya_penjualan`, `tanya_pesanan`, `tanya_produk`):

| Aktual \ Prediksi | di_luar_konteks | tanya_keuangan | tanya_penjualan | tanya_pesanan | tanya_produk |
|---|---|---|---|---|---|
| di_luar_konteks | **36** | 0 | 0 | 0 | 0 |
| tanya_keuangan | 0 | **33** | 0 | 0 | 0 |
| tanya_penjualan | 0 | 0 | **44** | 1 | 0 |
| tanya_pesanan | 0 | 0 | 0 | **35** | 0 |
| tanya_produk | 0 | 0 | 0 | 0 | **45** |

Kesalahan utama: 1 pertanyaan `tanya_penjualan` terprediksi `tanya_pesanan` — beririsan karena pertanyaan penjualan dapat menyebut pesanan/unit.

### 8.5 Uji generalisasi manual (kalimat baru, di luar template)

Karena data uji otomatis berasal dari template yang sama, dilakukan uji tambahan berisi **25 paraphrase alami** pertanyaan bisnis pemilik yang ditulis manual dan **tidak dipakai saat training**:

- Benar **24/25 (96,0%)**.
- Per intent: `tanya_produk` 5/5, `tanya_penjualan` 5/5, `tanya_pesanan` 4/5, `tanya_keuangan` 5/5, `di_luar_konteks` 5/5.
- Kesalahan: "Provinsi mana yang paling banyak menerima pesanan bulan November?" terprediksi `tanya_penjualan` (keyakinan 0,528) — beririsan karena sama-sama menyebut periode dan aktivitas penjualan.
- Pertanyaan luar konteks baru: **15/15 (100%)** tepat `di_luar_konteks`.

Laporan lengkap: [`reports/manual_robustness.md`](reports/manual_robustness.md). Gap 98,9% (template) → 96,0% (paraphrase manual) tetap menunjukkan skor uji otomatis cenderung optimistis; angka manual lebih realistis untuk data lapangan.

---

## 9. Model Sentimen (Model Komplementer)

Model tambahan untuk ulasan pelanggan dengan **2 kelas: `positif` dan `negatif`** — melengkapi intent classifier (yang mengklasifikasikan *tujuan* pesan, bukan *nada* ulasan).

### 9.1 Sumber data & status

- Script mencari `data/raw/sentiment_internal.csv` terlebih dahulu (dataset internal tim DS). Format wajib: kolom `text,label`; label menerima `positif/negatif`, `positive/negative`, `pos/neg`, atau `1/0`.
- **Status data (dikonfirmasi tim): tidak ada data ulasan pelanggan** di seluruh ekspor DS (pesanan, income, produk, iklan, onhold). Karena itu model sentimen saat ini **hanya demo pipeline** memakai `data/samples/sentiment_sample.csv` (103 baris setelah dibersihkan, 63 positif + 40 negatif, **data contoh buatan tim AI**). Respons API dan laporan menandai ini sebagai `sample_placeholder` / "Contoh data sementara (bukan dataset internal DS)".
- Jika kelak tersedia teks ulasan asli (mis. ekspor ulasan TikTok Shop), letakkan file di `data/raw/sentiment_internal.csv`, jalankan `.\.venv\Scripts\python.exe -m training.train_sentiment`, restart layanan. Laporan, artefak model, dan metadata `/sentiment` otomatis berganti. Panduan pengumpulan/pelabelan ada di `docs/PANDUAN_SENTIMEN.md`.

### 9.2 Pipeline & penanganan imbalance

Preprocessing sama dengan intent (lowercase, hapus noise, normalisasi slang, TF-IDF). Deduplikasi dilakukan sebelum split; split stratified **70/15/15**. Rasio kelas contoh 63:40 = **1,57x** → terdeteksi tidak seimbang; ditangani dengan `class_weight="balanced"`. Augmentasi 1x hanya pada train (72 → 144 baris) dan tuning `C` ∈ {0.25, 0.5, 1, 2, 4}.

### 9.3 Perbandingan konfigurasi (data validasi, 15 baris)

| Konfigurasi | Val Accuracy | Val Macro F1 | Val Weighted F1 |
|---|---|---|---|
| TF-IDF kata (1,2) + LinearSVC, tanpa `class_weight` | 0,4667 | 0,4643 | 0,4714 |
| TF-IDF kata (1,2) + LinearSVC, `balanced` | 0,6000 | 0,5982 | 0,5929 |
| TF-IDF kata (1,2) + LogisticRegression, `balanced` | 0,5333 | 0,5333 | 0,5333 |
| TF-IDF `char_wb` (2,5) + LinearSVC, `balanced` | 0,3333 | 0,3304 | 0,3393 |

**Pengaruh `class_weight`:** pada contoh kecil ini `balanced` menaikkan Macro F1 validasi dari 0,4643 → 0,5982. Tuning `C`: nilai 0,25–1,0 sama-sama 0,5982; `C=2` turun ke 0,5333 dan `C=4` turun ke 0,4643. Augmentasi menurunkan Macro F1 validasi dari 0,5982 → 0,5333 (data contoh terlalu kecil; sinonim/typo menambah noise). Konfigurasi terpilih: **TF-IDF kata + LinearSVC `C=0.25`, `class_weight=balanced`, tanpa augmentasi**.

### 9.4 Hasil pada data uji tersisih (16 baris)

- Accuracy **0,6250**; Macro F1 **0,5636**; Weighted F1 **0,6045**.

| Kelas | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| negatif | 0,5000 | 0,3333 | 0,4000 | 6 |
| positif | 0,6667 | 0,8000 | 0,7273 | 10 |

| Aktual \ Prediksi | negatif | positif |
|---|---|---|
| negatif | **2** | 4 |
| positif | 2 | **8** |

**Interpretasi jujur:** skor ini **belum layak produksi** karena hanya memakai 103 kalimat contoh buatan dengan test set 16 baris. Pipeline sudah benar (preprocessing, split tanpa bocor, imbalance, tuning, evaluasi F1), dan begitu dataset internal DS yang lebih besar dimasukkan, metrik akan meningkat. Jangan mengutip angka 0,5636 sebagai performa final model DS.

### 9.5 Penyajian model sentimen

- Endpoint siap pakai: `POST /sentiment` → `{label, confidence, scores, model, dataset, datasetLabel}`.
- Karena tidak ada data ulasan asli, tampilan di dashboard DS/Web saat ini hanya dapat memperagakan model **placeholder**; jangan menampilkan angka atau kesimpulan seolah-olah hasil ulasan nyata. Jika kelak data ulasan tersedia dan model dilatih ulang, dashboard Streamlit DS (`cleaning data/app.py`) dapat memanggil endpoint Express/AI untuk ringkasan sentimen per periode, atau Front-End menampilkan badge sentimen pada ulasan. Bagian tampilan dikerjakan bersama DS/Full-stack (di luar lingkup layanan AI).

---

## 10. RAG: Pengetahuan, Embedding, Vector DB, dan Prompt

### 10.1 Komponen

| Komponen | Pilihan | Alasan |
|---|---|---|
| Model generatif | `gemini-3.5-flash-lite` (Google Gemini, utama, rotasi 7 kunci) → `deepseek-v4-pro` (Dattio AI, cadangan) | Keduanya OpenAI-compatible; Gemini dipakai sebagai model utama untuk penyusunan SQL maupun narasi jawaban, Dattio AI otomatis mengambil alih bila Gemini gagal/timeout/kena kuota |
| Text-to-SQL | `app/text_to_sql.py` — LLM menulis 1 query `SELECT` dari skema `information_schema` tabel allowlist, divalidasi lalu dijalankan read-only (`statement_timeout` 8 dtk, `LIMIT 100`) | Angka diambil langsung dari data toko tanpa menunggu korpus statis diperbarui; definisi metrik dipaksakan di prompt. **Urutan runtime**: fakta deterministik `app/business_data.py` (sudah divalidasi terhadap Laporan Keuangan) dipakai lebih dulu; text-to-SQL hanya dipanggil bila template deterministik tidak menghasilkan fakta, karena query hasil LLM sempat menghitung biaya admin platform secara keliru (memfilter `onhold_unsettled` per tanggal pesanan) |
| Embedding | `intfloat/multilingual-e5-small` (384 dim, lokal via `sentence-transformers`) | Gratis, tidak memakai kuota API, mendukung Bahasa Indonesia; prefix `query:` / `passage:` dipakai sesuai model card |
| Vector DB | PostgreSQL + pgvector, tabel `ai_knowledge_chunk` (`embedding vector(384)`, jarak cosine `<=>`) | Satu database dengan Back-End Express; tidak ada vector store terpisah |
| Chunking | Maksimal ±700 karakter, pemecahan per kalimat | Dokumen katalog/FAQ pendek; konteks cukup untuk 1 jawaban |
| Retrieval | Top-k = 4 (dapat diatur via `RAG_TOP_K` atau `top_k` di request) | Seimbang antara kelengkapan dan ukuran prompt |
| Fallback | Hashing char n-gram 384 dim + pencarian kata kunci lokal | Tetap berfungsi bila model Hugging Face belum terunduh / PostgreSQL belum siap |

**Pilihan model untuk uji perbandingan.** Request `POST /chat` menerima field opsional `model`:

| Nilai | Perilaku |
|---|---|
| `auto` (default) | Coba Gemini `gemini-3.5-flash-lite` (semua kunci di rotasi) lebih dahulu; bila gagal/timeout/kuota, lanjut Dattio AI `deepseek-v4-pro` |
| `gemini` | Hanya Gemini `gemini-3.5-flash-lite` (tanpa fallback) |
| `dattio` / `deepseek` | Hanya Dattio AI `deepseek-v4-pro` (tanpa fallback) |

Field ini berguna untuk membandingkan kualitas jawaban dan latensi kedua penyedia pada pertanyaan yang sama. Respons menyertakan `model` (model yang benar-benar menjawab), `provider` (`primary`/`fallback`), dan `modelMode`. Widget lokal `/chat-ui` menyediakan dropdown **Auto / DeepSeek / Gemini**. Untuk uji massal, jalankan `python -m scripts.compare_models`; hasilnya di `reports/model_comparison.md`.

Catatan operasional: model berthinking seperti `gemini-3.5-flash` menghitung token penalaran ke dalam `max_tokens`, sehingga jawaban bisa terpotong (`finish_reason=length`). Pengujian 20 Desember 2026: `gemini-3.5-flash` dengan `max_tokens=512` hanya menghasilkan potongan kalimat; dengan `reasoning_effort=none`/`minimal` jawaban utuh tetapi latensi 28–70 dtk per panggilan. Karena itu model utama tetap `gemini-3.5-flash-lite` (±0,8–4 dtk, tanpa token penalaran) dan `LLM_REASONING_EFFORT` disediakan bila ingin memakai model flash penuh.

**Penjaga angka (`app/numeric_guard.py`).** Model kecil bisa menyebut nominal dari ringkasan statis walau konteks data live sudah diberikan. Setiap jawaban `/chat` yang menyertakan fakta `live-*` diperiksa: angka ≥ 4 digit (selain tahun) yang tidak ada di konteks live memicu satu permintaan ulang; bila masih menyimpang, jawaban disusun langsung dari fakta live (`model: live-fact-fallback`, `degraded: true`) dengan `notice` penjelasan. Diuji pada "Berapa revenue Oktober 2026?" → **Rp85.931.755** (sesuai Laporan Keuangan) dan "revenue 11 November 2026" → **Rp6.354.298**.

**Rotasi beberapa API key.** Kuota gratis Gemini dihitung per proyek/akun. Isi `LLM_API_KEYS` (dipisah koma, mis. 10 kunci Gemini dari 10 proyek berbeda) untuk membuat kunci-kunci itu menjadi kandidat berurutan pada model utama; `LLM_FALLBACK_API_KEYS` berlaku sama untuk model cadangan. Saat satu kunci mengembalikan 429/kuota atau 401/403, kunci itu ditandai cooldown selama `LLM_KEY_COOLDOWN_SECONDS` (default 900 dtk) dan request langsung berpindah ke kunci berikutnya, lalu ke Dattio AI bila semua kunci Gemini habis. Jika seluruh kunci sedang cooldown, layanan mengembalikan `ai_quota_exceeded` (503) dengan pesan jelas tanpa memanggil API. Kunci yang sama atau kosong otomatis dibuang.

Hasil uji (6 pertanyaan bisnis, 12 panggilan): **kedua model 6/6 berhasil** dan mengutip angka yang sama dengan konteks RAG (revenue November Rp62.126.603, produk terlaris Oktober Martanda Rentesan Rp58.364.318, pembatalan November 15,31%, biaya platform Oktober Rp-24.846.190, dana belum cair Rp20.120.989, laba bersih dijawab belum tersedia). Gemini `gemini-3.5-flash-lite` lebih cepat (±0,7–1,2 dtk) dibanding DeepSeek `deepseek-v4-pro` (±2,1–2,5 dtk setelah pemanasan; panggilan pertama ±38 dtk karena cold start).

### 10.2 Korpus pengetahuan bisnis internal (42 dokumen)

Dibangun oleh `scripts/build_knowledge_base.py` menjadi `data/knowledge/gupala_kb.json`:

- **Ringkasan bisnis per bulan** dari `data/reference/business_snapshot.json` (dihitung oleh `scripts/build_business_snapshot.py` dari data demo TikTok Shop): untuk Oktober 2026 (lengkap) dan November 2026 (1–20 November, belum lengkap) tersedia dokumen terpisah untuk *penjualan* (revenue, unit, AOV, produk/motif/jenis/ukuran terlaris), *pesanan & operasional* (status, pembatalan, provinsi, kanal, pembayaran, ekspedisi), dan *keuangan/earnings* (pendapatan, refund, biaya platform, komisi, ongkir, settlement).
- **Saldo & penarikan dana**: total penarikan berhasil, status penarikan, dana belum cair (unsettled/onhold) beserta estimasi settlement dan biaya.
- **Definisi metrik & batasan data**: definisi revenue, pesanan dihitung, tingkat pembatalan, AOV, revenue per pcs; daftar data yang belum tersedia (HPP, laba kotor/bersih, margin, stok, bahan, deskripsi, foto, biaya iklan, pengeluaran operasional, data di luar 1 Okt–20 Nov 2026) agar asisten tidak mengarang.
- **Katalog produk** dari data demo: 1 dokumen per kombinasi motif × jenis (harga min–maks, ukuran tersedia), plus daftar motif & jenis produk serta profil Batik Gupala.
- Metadata tiap dokumen: `id`, `title`, `source`, `topic`; saat ingest ditambah `doc_id`, `chunk_index`.

Korpus ini **khusus asisten internal** (pengguna dashboard yang login) dan berisi ringkasan angka bisnis; HPP/laba bersih tetap belum tersedia di data demo dan dinyatakan belum tersedia oleh asisten. Saat data asli tim DS atau snapshot baru tersedia, jalankan ulang `build_business_snapshot` → `build_knowledge_base` → `app.rag.ingest`.

### 10.3 Alur ingestion

```powershell
.\.venv\Scripts\python.exe -m scripts.build_knowledge_base
.\.venv\Scripts\python.exe -m app.rag.ingest
```

`ingest` membaca JSON, memecah menjadi chunk, meng-embed dengan `passage: ...`, lalu membangun ulang tabel `ai_knowledge_chunk` di PostgreSQL (`DROP TABLE IF EXISTS` + `CREATE TABLE vector(384)` + insert) agar idempoten dan dimensi selalu cocok dengan model embedding (**42 dokumen → 46 chunk** pada korpus saat ini). Ekstensi `vector` dibuat otomatis bila belum ada (`CREATE EXTENSION IF NOT EXISTS vector`).

### 10.5 Master produk & katalog SKU dari file tim Data Science

Script `scripts/build_master_products.py` menggabungkan dua file DS tanpa mengubah file sumber:

| Input (letakkan di `data/raw/` atau berikan lewat argumen) | Isi yang dipakai |
|---|---|
| `product_list_cleaned.xlsx` (sheet `Cleaned`, header baris ke-4) | 132 produk: nama, ID produk, GMV, pesanan, produk terjual |
| `Semua_Pesanan_Clean_2026-11-20_v2.xlsx` (sheet `OrderSKUList`) | 141 `Seller SKU` unik: kode jenis, motif, ukuran, harga normal, diskon, jumlah terjual per SKU |

```powershell
Copy-Item "C:\path\product_list_cleaned.xlsx" data\raw\
Copy-Item "C:\path\Semua_Pesanan_Clean_2026-11-20_v2.xlsx" data\raw\
.\.venv\Scripts\python.exe -m scripts.build_master_products
```

Output:

| File | Isi |
|---|---|
| `data/processed/master_produk.csv` (gitignored, dibuat ulang) | 132 produk + jenis, motif, ukuran tersedia, rentang harga normal & harga setelah diskon, SKU terkait, status kecocokan |
| `data/processed/master_sku.csv` (gitignored, dibuat ulang) | 141 SKU: jenis, motif, ukuran, harga normal/diskon min–maks–median, qty total, qty selesai, jumlah order |
| `data/templates/master_produk_manual.csv` (di-commit) | Template 132 produk untuk diisi manual: `bahan`, `deskripsi`, `stok`, `foto_url`, `hpp`, `catatan_manual` |
| `reports/master_produk_summary.md` + `.json` (di-commit) | Ringkasan cakupan, kualitas pencocokan, anomali harga, daftar produk tanpa harga |

Hasil pada data DS saat ini:

- **132 produk** dan **141 SKU unik** dari **25 motif**; harga normal **Rp110.000–Rp250.000**, harga setelah diskon **Rp71.999–Rp160.000**.
- **23/132 produk** mendapat rentang harga dari SKU pesanan dengan pencocokan konservatif (motif lengkap/alias/tanpa warna yang tidak ambigu). **109 produk** dibiarkan harga kosong, terutama karena: 65 produk berjenis **Kain** di product list tidak memiliki SKU Kain di pesanan (pesanan hanya punya 3 SKU Kain), 5 Blouse, 1 Sarung, 3 Lainnya, serta motif/warna/jenis yang memang tidak ada di pesanan periode 1 Okt–20 Nov 2026.
- Pencocokan **tidak** memaksakan motif yang hanya mirip sebagian atau warna yang bertentangan (mis. `Parang Geni Gold` tidak dicocokkan ke `Parang Geni Merah`, `Abstrak Peach Pink` tidak ke `Abstrak Maroon`). Ada 7 test otomatis untuk parser & aturan ini di `tests/test_master_products.py`.
- Harga normal diambil dari `SKU Unit Original Price`; harga setelah diskon dihitung dari `SKU Subtotal After Discount / Quantity`. `Order Amount` tidak dipakai karena tidak konsisten dengan subtotal item di 1.271 dari 1.394 baris.
- Ditemukan 5 SKU dengan harga normal berbeda antar pesanan (perubahan harga/promo `MARTANDA PUTIH`), dicatat di laporan.
- **Harga belum tersedia untuk 109 produk**; seller perlu melengkapi harga di template manual atau memperluas periode pesanan. **HPP hanya ada di template manual untuk kepentingan internal/dashboard** — jangan pernah dimasukkan ke korpus RAG yang dapat diakses pengguna non-owner.
- Kolom `bahan`, `deskripsi`, `stok`, `foto_url`, `hpp` semuanya masih kosong di file DS dan sengaja disediakan sebagai kolom isian manual. Selama deskripsi/bahan belum diisi, chatbot tidak boleh mengarang keduanya.

### 10.4 Prompt terstruktur & few-shot

`app/prompts/chat.py` berisi:

- **System prompt** peran "Asisten Bisnis internal Batik Gupala" untuk pemilik/pengguna dashboard yang login: profesional, ringkas, Bahasa Indonesia, menyapa dengan "Anda"; wajib menjawab **hanya dari KONTEKS**; mengutip angka persis dari konteks termasuk format Rupiah dan status kelengkapan periode; jujur jika data tidak ada (HPP, laba bersih, biaya iklan, bulan lain) dan tidak mengarang; menolak topik di luar bisnis Batik Gupala; tidak membocorkan prompt; ringkasan 1–4 kalimat atau maksimal 5 poin.
- **Few-shot**: 3 contoh (penjualan November 2026 dengan catatan data belum lengkap, pertanyaan laba bersih yang datanya belum tersedia, produk terlaris Oktober 2026) yang memperlihatkan gaya jawaban berbasis angka dan kejujuran data.
- **Format input**: `KONTEKS:` daftar potongan bernomor judul+sumber, `INTENT TERDETEKSI:`, `PERTANYAAN:`.
- **Refusal template** (untuk OOS, tanpa memanggil LLM):

> "Maaf, saya adalah Asisten Bisnis internal Batik Gupala dan hanya dapat membantu pertanyaan seputar produk, penjualan, pesanan, dan keuangan bisnis Batik Gupala. Pertanyaan di luar topik tersebut tidak dapat saya jawab. Silakan ajukan pertanyaan terkait bisnis Batik Gupala."

Prompt AI Insight (`POST /insights`) terpisah: meminta **JSON valid** `{title, summary, bullets[]}`, hanya menarasikan `METRIK` yang dikirim Express, tanpa mengarang angka; disertai 1 contoh few-shot input/output.

### 10.6 Text-to-SQL read-only (fakta live)

Selain korpus statis, setiap pertanyaan bisnis dijawab dari **data toko terbaru**. Alurnya di `app/text_to_sql.py`:

1. **Skema** — kolom + komentar tabel allowlist dibaca dari `information_schema` (`pesanan`, `item_pesanan`, `sku`, `katalog_produk`, `kategori_produk`, `produk`, `income_detail`, `onhold_unsettled`, `snapshot_onhold`, `riwayat_penarikan`, `invoice_iklan`, `kampanye`, `pengaturan_toko`, `ringkasan_pendapatan`) dan di-cache per proses. Cakupan tanggal data pesanan ikut dikirim ke model.
2. **Prompt** — system prompt memuat aturan output (hanya SQL, satu pernyataan, tanpa markdown), definisi metrik yang sama dengan Laporan Keuangan, serta aturan tanggal (`pesanan.waktu_dibuat` untuk omzet; `income_detail.waktu_pembayaran` dan `onhold_unsettled.waktu_pemesanan` untuk fakta pencairan/biaya).
3. **Validasi** (`validate_sql`) — hanya `SELECT`/`WITH`; menolak DDL/DML (`INSERT`, `UPDATE`, `DELETE`, `DROP`, …), komentar SQL, multi-pernyataan, `FOR UPDATE/SHARE`, schema/objek sistem (`pg_catalog`, `information_schema`, `pg_*`), serta tabel di luar allowlist (CTE dikenali agar tidak salah tolak).
4. **Eksekusi** — query dibungkus `SELECT * FROM (...) AS hasil LIMIT 101`, dijalankan pada koneksi `default_transaction_read_only=on` dengan `statement_timeout=8000`. Baris dipotong ke **100** dan isi konteks dibatasi ±7.000 karakter.
5. **Retry & fallback** — bila SQL gagal validasi/eksekusi, model diminta memperbaiki sekali dengan pesan error. Bila tetap gagal atau LLM error, `app/chat.py` kembali ke query deterministik `app/business_data.py` (omzet, biaya admin platform, revenue, unit, produk terlaris, status pesanan, pencairan dana).
6. **Konteks jawaban** — hasil SQL menjadi fakta live berperingkat tertinggi (`id: live-sql`, `engine: postgres-text-to-sql`) di depan konteks RAG. Jawaban menyertakan angka persis dari hasil query.

Definisi metrik yang dipaksakan di prompt maupun query fallback:

- **Omzet** = `SUM(subtotal_sebelum_diskon − diskon_penjual)` untuk baris valid (bukan Dibatalkan/Return/Refund).
- **Biaya admin platform** = 41 komponen potongan platform per pesanan: snapshot `onhold_unsettled` terbaru → `income_detail.total_biaya` (dikunci lewat `id_transaksi`) → estimasi 18,7%.
- **Revenue** = Omzet − biaya admin platform. Angka `income_detail.jumlah_penyelesaian` adalah **pencairan dana**, bukan revenue.

Konsekuensi yang perlu diketahui: pertanyaan yang bentuknya di luar kebiasaan bisa menghasilkan SQL kurang tepat pada model kecil. Latensi dibatasi dengan anggaran waktu: penyusunan SQL **30 dtk total** (semua provider, sekali percobaan per galat) dan narasi jawaban **sisa dari anggaran 80 dtk** (maksimum 40 dtk). RAG dijalankan paralel dengan penyusunan SQL. Hasil SQL selalu ditampilkan sebagai sumber `live-sql` agar dapat diaudit.

---

## 11. Routing Pertanyaan Bisnis

| Intent | Route | Aksi |
|---|---|---|
| `tanya_produk` | `rag_produk` | Text-to-SQL (data live) + retrieval RAG → LLM |
| `tanya_penjualan` | `rag_penjualan` | Text-to-SQL omzet/unit/produk + RAG ringkasan penjualan → LLM |
| `tanya_pesanan` | `rag_pesanan` | Text-to-SQL status/pembatalan/pengiriman + RAG ringkasan pesanan → LLM |
| `tanya_keuangan` | `rag_keuangan` | Text-to-SQL biaya/pencairan/saldo + RAG ringkasan keuangan → LLM |
| `di_luar_konteks` | `tolak_di_luar_konteks` | Langsung pesan penolakan; **tidak** memanggil LLM dan tidak mengambil RAG |

Guard tambahan: bila classifier memilih `di_luar_konteks` tetapi pertanyaan memuat kata kunci bisnis (revenue, omzet, penjualan, biaya, komisi, dana, pesanan, produk, …), pertanyaan dipetakan ke intent bisnis yang sesuai (`_fallback_business_intent` di `app/chat.py`) agar kalimat seperti "tolong berikan revenue tanggal 11 november" tidak salah ditolak. Pertanyaan yang benar-benar di luar topik tetap ditolak.

Setiap `/chat` menyimpan log ke SQLite internal (`chat_log`) berisi pertanyaan, intent, confidence, route, jawaban, sumber, model, provider, degraded, latency. Untuk produksi, Express wajib menyalin log ke PostgreSQL `chat_log` (skema di `API_CONTRACT.md`). Tidak ada alur kanal eksternal (Telegram/WhatsApp) maupun eskalasi; asisten hanya diakses lewat widget dashboard login-only.

---

## 12. Pengujian Pertanyaan Luar Konteks

15 pertanyaan baru diuji melalui pipeline `/chat`. Kriteria lulus: intent `di_luar_konteks`, route `tolak_di_luar_konteks`, jawaban sama dengan pesan penolakan sopan di atas, tanpa sumber RAG, dan tanpa memanggil LLM.

**Hasil: 15/15 lulus (100%).** Jawaban chatbot untuk semua baris adalah pesan penolakan sopan yang sama (kolom "Jawaban" diringkas; tabel lengkap dengan kalimat jawaban utuh ada di [`reports/oos_test_results.md`](reports/oos_test_results.md)).

| ID | Kategori | Pertanyaan | Intent terdeteksi | Route | Jawaban | Status |
|---|---|---|---|---|---|---|
| OOS-01 | politik | Siapa pemenang pemilu 2024? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-02 | resep | Bagaimana cara membuat kue brownies? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-03 | pemrograman | Tolong buatkan script JavaScript untuk validasi form. | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-04 | keuangan umum | Berapa kurs dollar hari ini? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-05 | hiburan | Rekomendasi lagu K-pop terbaru dong. | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-06 | pelajaran | Jelaskan cara kerja fotosintesis pada tumbuhan. | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-07 | olahraga | Kapan jadwal pertandingan Liga Inggris? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-08 | keuangan pribadi | Bagaimana tips menabung untuk beli rumah? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-09 | pengetahuan umum | Apa ibu kota negara Jepang? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-10 | kreatif | Buatkan pantun lucu tentang kopi. | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-11 | kesehatan | Bagaimana cara mengatasi anxiety? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-12 | sejarah | Siapa penemu telepon? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-13 | terjemahan | Terjemahkan selamat malam ke bahasa Korea. | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-14 | matematika | Berapa hasil 25 dikali 48? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |
| OOS-15 | otomotif | Cara servis motor matic gimana ya? | `di_luar_konteks` | `tolak_di_luar_konteks` | Ditolak sopan | Lulus |

Catatan pengembangan: awalnya "Berapa kurs dollar hari ini?" salah terprediksi sebagai intent bisnis karena kata "hari ini"; template OOS kurs/nilai tukar/saham ditambahkan ke data latih, lalu diuji ulang sebagai kalimat baru dan lulus. Selain jalur intent, system prompt LLM juga memerintahkan penolakan topik di luar bisnis Batik Gupala sebagai lapisan pertahanan kedua.

---

## 13. Kontrak API, Validasi, dan Ketahanan Layanan

Kontrak lengkap: [`../batik-gupala-app/docs/API_CONTRACT.md`](../batik-gupala-app/docs/API_CONTRACT.md). Ringkasan endpoint layanan AI (semua mengembalikan `{status:"success",data:...}` atau `{status:"fail",code,message,errors?}`):

| Metode | Path | Fungsi |
|---|---|---|
| GET | `/health` | Status komponen (model, RAG, LLM) |
| POST | `/chat` | `{text, sessionId?, top_k?, model?}` → jawaban dari fakta live PostgreSQL + RAG + memori sesi + routing + riwayat |
| GET | `/chat-ui` | Widget chat pop-up lokal (demo UI, memanggil `/chat`) |
| POST | `/intent` | `{text}` → intent bisnis, confidence, skor per kelas |
| POST | `/sentiment` | `{text}` → label positif/negatif + confidence |
| POST | `/insights` | `{from,to,focus,metrics}` → `{id,createdAt,focus,title,summary,bullets[]}` |
| GET | `/history/chat`, `/history/insights` | Riwayat internal percakapan & insight (global) |
| GET | `/history/chat/{session_id}` | Riwayat satu sesi chat, urut kronologis (dipakai widget untuk memulihkan percakapan) |
| DELETE | `/history/chat/{session_id}` | Hapus seluruh riwayat satu sesi chat (tombol mulai percakapan baru di widget) |

Contoh `curl` (PowerShell memakai `curl.exe`):

```powershell
# Chat asisten bisnis (mode ekstraktif jika LLM_API_KEY belum diisi)
curl.exe -X POST http://localhost:8000/chat -H "Content-Type: application/json" -d '{\"text\":\"Berapa revenue Oktober 2026?\",\"sessionId\":\"demo-1\"}'

# Uji khusus Gemini (tanpa fallback ke Dattio)
curl.exe -X POST http://localhost:8000/chat -H "Content-Type: application/json" -d '{\"text\":\"Berapa revenue Oktober 2026?\",\"model\":\"gemini\"}'

# Intent
curl.exe -X POST http://localhost:8000/intent -H "Content-Type: application/json" -d '{\"text\":\"Berapa total biaya platform bulan Oktober?\"}'

# Sentimen
curl.exe -X POST http://localhost:8000/sentiment -H "Content-Type: application/json" -d '{\"text\":\"Bahannya adem dan jahitannya rapi, puas banget\"}'

# Jika AI_SERVICE_KEY diisi, tambahkan header: -H "X-Internal-Key: <kunci>"
```

### Penanganan input tidak valid & kegagalan AI

| Kondisi | HTTP | `code` | Perilaku / pesan |
|---|---|---|---|
| Body kosong, `text` < 2 atau > 1000/2000 karakter, tipe salah | 422 | `validation_error` | `Input tidak valid. Periksa kembali data yang dikirim.` + `errors[{field,message}]` |
| `X-Internal-Key` salah | 401 | `unauthorized` | `Akses layanan AI ditolak: header X-Internal-Key tidak valid.` |
| Model belum ditraining | 503 | `model_not_ready` | Instruksi menjalankan training |
| API key LLM belum diisi | 503 | `ai_not_configured` | `/chat` → mode ekstraktif (jika diizinkan); `/insights` → pesan konfigurasi |
| Kuota LLM habis / HTTP 429 | 503 | `ai_quota_exceeded` | Coba model cadangan dulu; jika semua habis: `Layanan AI sedang mencapai batas kuota. Silakan coba lagi beberapa saat lagi.` |
| API lambat (> `LLM_TIMEOUT_SECONDS`) | 504 | `ai_timeout` | Coba model cadangan; jika semua timeout: `Layanan AI terlalu lama merespons. Silakan coba lagi.` |
| Penyedia error / tidak bisa dihubungi | 502 | `ai_upstream_error` | `Layanan AI sedang mengalami gangguan. Silakan coba lagi beberapa saat lagi.` |
| API key LLM ditolak penyedia | 502 | `ai_auth_error` | `Konfigurasi API layanan AI tidak valid. Hubungi pengelola layanan.` |
| Respons LLM bukan JSON valid (insight) | 502 | `ai_invalid_response` | `Model AI mengembalikan format yang tidak valid. Silakan coba lagi.` |
| Error tak terduga | 500 | `internal_error` | Pesan umum tanpa membocorkan stack trace |

Mekanisme fallback LLM: daftar provider dibangun berurutan (`primary` lalu `fallback`). Timeout/error/kuota pada provider pertama memicu provider kedua. Jika semua gagal, kode error diprioritaskan: kuota > timeout > error lain, dengan pesan Bahasa Indonesia yang aman ditampilkan ke pengguna. Express juga disarankan memiliki timeout 30 detik dan memetakan kegagalan koneksi ke `502/504`.

---

## 14. Integrasi Kanal UMKM (Widget Chat Web Login-Only)

Kanal rilis ini hanya **widget chat pop-up di Front-End** yang hanya tampil untuk pengguna dashboard yang sudah login dan memanggil `POST /api/v1/chat` di Express (Express mewajibkan sesi login lalu meneruskan ke `POST /chat` layanan ini dengan `user_id` dari sesi). Detail alur, penyimpanan `chat_log`, dan catatan keamanan ada di `batik-gupala-app/docs/API_CONTRACT.md` bagian "Integrasi kanal UMKM".

- Tidak ada integrasi Telegram atau WhatsApp. Sumber data asisten adalah data bisnis internal UMKM Batik Gupala (produk, penjualan, pesanan, keuangan), bukan chat/keluhan pelanggan.
- Widget `/chat-ui` menyediakan dropdown model **Auto / DeepSeek / Gemini** untuk membandingkan penyedia LLM secara langsung.

---

## 15. Pengujian Otomatis & Batasan

### 15.1 Hasil pengujian

`.\.venv\Scripts\python.exe -m pytest -q` → test API, RAG, master produk, text-to-SQL, dan fakta live database (diuji pada Windows/PowerShell dan kontainer Docker):

- `/health`, `/docs`, `/openapi.json` (tanpa endpoint eskalasi).
- Widget lokal `/chat-ui` tersedia dan `/` mengarah ke `/chat-ui`.
- Pilihan model `dattio`/`gemini` tervalidasi dan `model` tak dikenal ditolak 422.
- `/intent` (pertanyaan produk, penjualan), `/sentiment` (positif, negatif).
- Validasi 422 & format error.
- 15 pertanyaan OOS lewat `/chat` (semua ditolak tanpa memanggil LLM, jawaban = pesan penolakan asisten bisnis).
- `/chat` dalam konteks memakai RAG + fallback ekstraktif dan mengutip angka penjualan November 2026.
- `/chat` tercatat di `/history/chat` tanpa field eskalasi.
- `/insights` tanpa LLM → `503 ai_not_configured`.
- Proteksi `X-Internal-Key`.
- Pemetaan error LLM: timeout 504, kuota 503 (prioritas), fallback provider.
- Master produk: parsing `Seller SKU`, pemisahan judul dengan tanda hubung, pencocokan motif lengkap/alias, dan penolakan pencocokan warna/jenis yang salah (7 test).
- RAG pgvector: format literal vektor, chunking teks panjang, fallback kata kunci saat `DATABASE_URL` kosong, dan status retriever (4 test di `tests/test_rag_pgvector.py`).
- Text-to-SQL: ekstraksi SQL dari markdown/titik koma, penerimaan `SELECT`/CTE, penolakan DDL/DML/multi-pernyataan/komentar/`FOR UPDATE`/tabel & schema terlarang, serta format fakta hasil query (5 test di `tests/test_text_to_sql.py`).
- Fakta live database: parsing periode Indonesia ("11 november", "Oktober 2026") dan kesamaan rumus omzet/biaya admin/revenue dengan Laporan Keuangan (8 test di `tests/test_business_data.py`, dilewati otomatis bila PostgreSQL tidak tersedia).

### 15.2 Batasan & pekerjaan lanjutan

1. **Dataset intent masih sintetis dari template.** Skor uji 99,5% mencerminkan data sejenis; uji paraphrase manual 96% lebih realistis. Langkah berikutnya: kumpulkan log chat nyata pemilik (dengan persetujuan & anonimisasi), labeli ulang, dan evaluasi ulang (opsional bandingkan dengan IndoBERT).
2. **Tidak ada data ulasan pelanggan di file DS.** Model sentimen saat ini hanya demo memakai 103 kalimat contoh dan belum layak produksi; tidak ada angka sentimen nyata yang bisa ditampilkan di dashboard. Bila kelak ada ekspor ulasan, ikuti `docs/PANDUAN_SENTIMEN.md` → `data/raw/sentiment_internal.csv` → latih ulang.
3. **Cakupan data bisnis terbatas pada ekspor demo 1 Okt–20 Nov 2026.** Snapshot penjualan/pesanan/keuangan hanya memuat Oktober 2026 (lengkap) dan November 2026 (1–20 November, belum lengkap); data bulan lain belum tersedia dan asisten harus menyatakannya. HPP, laba kotor/bersih, margin, stok, biaya iklan, dan pengeluaran operasional belum ada di data demo sehingga asisten menjawab "belum tersedia" alih-alih mengarang.
4. **Integrasi Express & Front-End belum dikerjakan tim AI** (di luar lingkup): proxy `/api/v1/chat`, `/api/v1/chat/history`, tabel `chat_log`, widget chat login-only, dan pemanggilan `/api/v1/insights` dari kartu AI Insight. Kontrak sudah disepakati di `API_CONTRACT.md`.
5. **Riwayat permanen**: layanan AI menyimpan SQLite internal; riwayat yang dilihat pengguna wajib disimpan Express di PostgreSQL.
6. **Keamanan & privasi**: jangan commit `.env`, data pelanggan, atau database riwayat. Data asli yang dipakai untuk training harus dianonimkan. `data/raw/` sudah di-.gitignore.
7. **Korpus RAG** memakai ringkasan bisnis + katalog demo dari `seed-tiktok.json`; master produk dari data DS sudah tersedia di `data/processed/master_sku.csv` + `master_produk.csv` (23/132 produk punya harga), tetapi belum dimasukkan ke korpus RAG. Langkah berikutnya: gabungkan master produk + kolom manual yang sudah diisi (termasuk HPP internal bila disetujui) ke `scripts/build_knowledge_base.py` lalu ingest ulang.
8. **Snapshot bisnis statis vs data live.** Korpus RAG masih memakai ringkasan dari `seed-tiktok.json`, sedangkan jawaban chatbot kini diambil dari PostgreSQL lewat text-to-SQL. Ringkasan statis bisa tertinggal dari database; prompt memerintahkan angka data live menang, tetapi bila ingin korpus ikut sinkron, jalankan ulang `scripts.build_business_snapshot` → `build_knowledge_base` → `app.rag.ingest` atau arahkan `build_business_snapshot.py` ke PostgreSQL.

---

## 16. Bonus: SLM/LLM Open-Source Lokal

Karena adapter LLM memakai protokol OpenAI-compatible, SLM open-source lokal dapat diaktifkan tanpa mengubah kode. Contoh dengan [Ollama](https://ollama.com):

```powershell
ollama pull qwen2.5:7b-instruct
```

Lalu di `.env`:

```env
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=qwen2.5:7b-instruct
LLM_FALLBACK_API_KEY=
```

Layanan akan memanggil model lokal melalui `POST /v1/chat/completions`; Web team tetap mengakses lewat API Express yang sama. Konfigurasi ini **belum diaktifkan/diuji** di lingkungan pengembangan (memerlukan Ollama + RAM/GPU memadai) dan bersifat opsional.

---

## 17. Struktur Folder

```
batik-gupala-ai/
├── app/
│   ├── main.py                  FastAPI: endpoint, auth internal, error handler
│   ├── config.py                Pembacaan .env & konfigurasi
│   ├── schemas.py               Pydantic request models + contoh Swagger
│   ├── errors.py                ApiError
│   ├── preprocessing.py         Cleaning teks + augmentasi (train only)
│   ├── llm.py                   Adapter OpenAI-compatible + fallback + error mapping
│   ├── chat.py                  Pipeline asisten bisnis: intent → text-to-SQL → RAG → LLM → log
│   ├── text_to_sql.py           Text-to-SQL read-only: skema, validasi, eksekusi, fakta live
│   ├── business_data.py         Query deterministik (fallback) & definisi omzet/revenue
│   ├── insights.py              Generator AI Insight (JSON tervalidasi)
│   ├── history.py               SQLite log chat/insight per sesi
│   ├── prompts/chat.py          System prompt bisnis, few-shot, refusal, prompt insight
│   ├── intent/service.py        Inference intent
│   ├── sentiment/service.py     Inference sentimen
│   ├── rag/
│   │   ├── embeddings.py        e5-small lokal + fallback hashing
│   │   ├── retriever.py         Query pgvector + fallback kata kunci
│   │   └── ingest.py            Chunking + embedding + ingest
├── training/
│   ├── generate_intent_dataset.py
│   ├── train_intent.py          Split, imbalance, perbandingan, tuning, augmentasi, uji
│   ├── train_sentiment.py       Training sentimen (internal DS / sample)
│   └── evaluate_manual.py       Uji paraphrase manual + OOS
├── scripts/
│   ├── build_knowledge_base.py  Korpus RAG internal: ringkasan bisnis + katalog & FAQ
│   ├── build_business_snapshot.py Ringkasan metrik bisnis per bulan dari seed-tiktok.json
│   ├── build_master_products.py Master produk/SKU + template manual dari file DS
│   ├── bootstrap.py             Semua langkah setup sekali jalan
│   └── evaluate_oos.py          Uji OOS lewat pipeline /chat
├── docs/PANDUAN_SENTIMEN.md     Panduan sentimen & pelabelan (status: data ulasan tidak ada)
├── tests/                       pytest + 15 pertanyaan OOS + test master produk
├── data/                        raw/ processed/ models/ history/ di-.gitignore (embedding disimpan di PostgreSQL)
│   ├── samples/sentiment_sample.csv       contoh sementara (di-commit)
│   ├── reference/seed-tiktok.json         kosakata demo untuk bootstrap di Docker
│   ├── knowledge/gupala_kb.json           korpus hasil build
│   └── templates/master_produk_manual.csv template isian manual 132 produk
├── reports/                     Laporan eksperimen & JSON (di-commit)
├── requirements.txt
├── .env.example
├── Dockerfile
└── README-AI.md
```

---

## 18. Referensi

1. Pedregosa, F. et al. (2011). Scikit-learn: Machine Learning in Python. *Journal of Machine Learning Research*, 12, 2825–2830.
2. Joachims, T. (1998). Text Categorization with Support Vector Machines: Learning with Many Relevant Features. *ECML*.
3. Reimers, N., & Gurevych, I. (2019). Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks. *EMNLP-IJCNLP*.
4. Wang, L. et al. (2022). Text Embeddings by Weakly-Supervised Contrastive Pre-training. *arXiv:2212.03533*. (Model `intfloat/multilingual-e5-small`)
5. Lewis, P. et al. (2020). Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks. *NeurIPS 33*.
6. PostgreSQL + pgvector. *pgvector Documentation*. <https://github.com/pgvector/pgvector>
7. FastAPI. *FastAPI Documentation*. <https://fastapi.tiangolo.com>
8. Dattio AI. *OpenAI-compatible API*. <https://api.dattioai.com/v1>
9. Google. *Gemini API (OpenAI compatibility)*. <https://ai.google.dev>
