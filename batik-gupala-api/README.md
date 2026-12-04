# Batik Gupala API

Backend dashboard UMKM Batik Gupala (Express 5, PostgreSQL, Better Auth, RabbitMQ).
Data masuk lewat impor CSV ekspor TikTok Shop (bukan cron/API TikTok).

## Setup

```bash
npm i express cors helmet pg better-auth zod amqplib
npm i node-pg-migrate
cp .env.example .env          # isi BETTER_AUTH_SECRET (min. 32 karakter)
docker compose up -d          # PostgreSQL + RabbitMQ
npm run migrate up
npm run dev
```

Cek: `GET http://localhost:3000/api/health`

## Struktur

```
db/schema.sql          skema lengkap (acuan; dipakai migrasi awal)
migrations/            node-pg-migrate (ESM)
src/routes/            definisi endpoint
src/controller/        handler request/response
src/repositories/      query SQL (node-postgres)
src/validations/       skema zod (query, body, baris CSV)
src/middlewares/       auth, validate, error
src/lib/auth.js        konfigurasi Better Auth
```

## Catatan

- Jadikan admin pertama lewat SQL:
  `UPDATE "user" SET role = 'master_admin' WHERE email = '...';`
  Setelah akun dibuat, matikan sign up publik (`emailAndPassword.disableSignUp`).
- Skema CSV ada di `src/validations/import.validation.js`. Baris ke-2 file
  "Semua pesanan" adalah deskripsi kolom; worker import harus melewatinya.
- Jangan commit file CSV/XLSX UMKM (sudah ada di `.gitignore`).
