# Penjelasan Integrasi Layanan Gen AI ke Tim Backend

Halo tim Backend (`batik-gupala-api`), berikut penjelasan kondisi integrasi layanan Gen AI (`batik-gupala-ai/`) saat ini dan apa yang perlu disiapkan di sisi Express. Kontrak resmi tetap mengacu ke `batik-gupala-app/docs/API_CONTRACT.md` bagian "Gen AI & Data Science".

## Gambaran besar

Layanan AI adalah layanan FastAPI terpisah di port 8000 yang sudah berjalan dan sudah terhubung ke PostgreSQL yang sama dengan backend (`batik_gupala`, port 5433, image `pgvector/pgvector:pg16`). Layanan ini menangani chat asisten bisnis, intent, sentimen, dan insights dengan RAG berbasis pgvector.

Yang penting dipahami: **frontend tidak memanggil layanan AI langsung**. Semua permintaan lewat Express supaya sesi login, API key, dan riwayat percakapan tetap terkendali di backend.

```
Frontend (widget chat login-only)
  -> POST /api/v1/chat (Express)
  -> POST {AI_SERVICE_URL}/chat (FastAPI + header X-Internal-Key)
  -> LLM + RAG dari tabel ai_knowledge_chunk
  -> Express simpan ke tabel chat_log
  -> respons dikembalikan ke frontend
```

## Yang sudah siap dari sisi AI

- Endpoint: `POST /chat`, `POST /insights`, `POST /intent`, `POST /sentiment`, `GET /health`, `GET /history/chat`, `GET /history/insights`.
- Database: tabel `ai_knowledge_chunk` sudah terisi 46 chunk (ekstensi `vector` 1.0.0, embedding dimensi 384) di DB `batik_gupala` yang sama dengan backend. Tabel ini milik layanan AI dan tidak perlu disentuh Express.
- Respons `/chat` sudah menyertakan `intent`, `confidence`, `route`, `answer`, `sources`, `model`, `provider`, `degraded`, `latencyMs`, dan `logId`.
- Jika PostgreSQL mati, layanan AI otomatis fallback ke pencarian kata kunci lokal, jadi backend cukup meneruskan request.

## Yang belum ada di sisi Backend

Hasil pengecekan kode Express saat ini:

1. Belum ada route `POST /api/v1/chat` dan `GET /api/v1/chat/history` di `src/routes/index.js`.
2. Belum ada kode yang memanggil layanan AI.
3. Tabel `chat_log` belum ada di `db/schema.sql`, migrasi, maupun database.
4. Env `AI_SERVICE_URL` dan `AI_SERVICE_KEY` belum ada di `src/config/env.js` dan `.env.example`.
5. `AI_SERVICE_KEY` di layanan AI juga belum diisi, jadi proteksi `X-Internal-Key` belum aktif. Perlu disepakati dulu nilainya.

## Yang diharapkan dari Backend

Pada intinya Express menjadi perantara dan penyimpan riwayat:

1. **Meneruskan chat**: `POST /api/v1/chat` wajib sesi login, lalu memanggil `POST {AI_SERVICE_URL}/chat` dengan body `{ text, top_k?, model? }` dan header `X-Internal-Key: <AI_SERVICE_KEY>`. Timeout disarankan 60 detik karena cold start memuat model embedding bisa sekitar 40 detik saat pertama kali jalan.
2. **Menyimpan riwayat**: hasil chat disimpan ke tabel `chat_log` (skema SQL ada di kontrak, bagian "Penyimpanan riwayat"): `user_id` dari sesi, `channel = 'web'`, `question`, `intent`, `confidence`, `route`, `answer`, `sources`, `model`, `provider`, `degraded`, `latency_ms`, dan `ai_log_id` dari `logId` layanan AI.
3. **Menyediakan riwayat**: `GET /api/v1/chat/history` membaca dari `chat_log` milik pengguna yang berhak, bukan dari SQLite internal layanan AI.
4. **Menangani error dengan ramah**: bila layanan AI tidak bisa dihubungi, kembalikan `502 AI_UNAVAILABLE`; bila melewati batas waktu, `504 AI_TIMEOUT`. Untuk error lain (422/503/502/504) teruskan `code` dan `message` dari layanan AI agar frontend bisa menampilkan pesan yang tepat.

Detail lengkap kontrak request/response, kode error, dan contoh SQL `chat_log` sudah tersedia di `batik-gupala-app/docs/API_CONTRACT.md`. Ringkasan arsitektur juga ada di `batik-gupala-ai/README-AI.md`.

## Yang perlu disepakati bersama

1. Apakah tim Backend yang membuat tabel `chat_log` beserta migrasinya.
2. Siapa yang mengisi nilai `AI_SERVICE_KEY` di `.env` Express dan layanan AI.
3. Format `limit`/paginasi untuk `GET /api/v1/chat/history`.
4. Siapa yang melakukan warm-up `/health` setelah deploy agar request pertama tidak lambat.

Jika ada bagian kontrak yang kurang jelas atau perlu disesuaikan dengan pola kode Express yang sudah ada, silakan diskusikan sebelum implementasi.
