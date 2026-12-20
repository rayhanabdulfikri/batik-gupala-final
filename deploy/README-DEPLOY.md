# Panduan Migrasi & Deploy ke VPS (produksi)

Server: **gupala-prod** — VPS KVM, Ubuntu 24.04 LTS, 2 vCPU / 4 GB / 60 GB NVMe,
IP bersama `38.101.58.107`, SSH port **20137**, domain `batikgupala.my.id`.

Stack yang berjalan (satu `docker compose`):

| Service | Isi | Port |
|---|---|---|
| `db` | PostgreSQL 16 + pgvector (`pgvector/pgvector:pg16`) | internal saja |
| `api` | Express `batik-gupala-api` (Better Auth, importer, laporan) | internal 3000 |
| `ai` | FastAPI `batik-gupala-ai` (RAG + text-to-SQL + narasi LLM) | internal 8000 |
| `web` | Nginx + `dist/` dashboard; proxy `/api/` (termasuk `/api/ai/`) ke api; `/ai/` ditolak 404 | publik 80/443 |

---

## 0. Prasyarat di panel hosting & DNS

Domain dan VPS dari **dua penyedia berbeda**:

- **Domain `batikgupala.my.id`** terdaftar di **idcloudhost** (`portal.idcloudhost.com`) —
  hanya untuk kepemilikan/perpanjangan; nameserver-nya sudah didelegasikan ke
  `mega.ns.dnscloud.id` & `nadia.ns.dnscloud.id`, jadi DNS dikelola di **dnscloud**.
- **VPS** di **vpshosting.id** (`my.vpshosting.id`) — panel untuk domain/port 80-443.

Langkah:

1. **Panel VPS (vpshosting.id) → Domain & Website (port 80/443)**: tambahkan
   `batikgupala.my.id` (cukup domain utama; `www` ikut). Ini membuka jalur 80/443 ke VPS.
2. **DNS (dnscloud.id, menu DNS record)**: karena NS publik saat ini sudah mengarah ke
   dnscloud, cukup ubah di sana (tidak perlu ganti nameserver di idcloudhost):
   - `A @` : `103.214.112.181` → **`38.101.58.107`**, **Proxy: matikan** (DNS only).
   - `A www` : `103.214.112.181` → **`38.101.58.107`**, **Proxy: matikan**.
   - Hapus record `A`/`CNAME` lain yang masih menunjuk `103.214.112.181`.
   - Biarkan record `NS` apa adanya.
   - Jika panel dnscloud menolak menyimpan karena status zona `pending_verification`,
     selesaikan verifikasi di panel tersebut (atau pindahkan DNS ke idcloudhost/Cloudflare
     dengan mengganti nameserver di portal idcloudhost).
3. Tunggu propagasi (`nslookup batikgupala.my.id 1.1.1.1` harus menjawab `38.101.58.107`).

> Jika suatu saat ingin memakai Cloudflare: ganti nameserver di portal **idcloudhost**
> ke nameserver Cloudflare, lalu buat A `@`/`www` → `38.101.58.107` (DNS only sampai
> sertifikat VPS terpasang).

## 1. Masuk ke server & pasang Docker

```bash
ssh -p 20137 root@38.101.58.107
```

```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
docker --version && docker compose version
```

Opsional (firewall): `ufw allow 20137/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable`

## 2. Unggah kode project dari laptop

Jalankan di **PowerShell laptop** (folder root repo):

```powershell
cd "C:\Users\dell\Documents\batik gupala\batik-gupala-dashboard"
tar --exclude=node_modules --exclude=.venv --exclude=dist --exclude=archives --exclude=.git `
    -czf gupala-src.tgz batik-gupala-api batik-gupala-ai batik-gupala-app deploy
scp -P 20137 gupala-src.tgz root@38.101.58.107:/opt/
```

Di server:

```bash
mkdir -p /opt/batik-gupala
tar -xzf /opt/gupala-src.tgz -C /opt/batik-gupala
cd /opt/batik-gupala/deploy
cp nginx/default.conf nginx/active.conf
mkdir -p certbot/www certbot/conf backups
chmod 600 .env
chmod +x backup-db.sh
```

> Alternatif: `git clone` lalu checkout branch, tetapi perubahan API/dashboard di laptop
> saat ini belum semuanya di-commit, jadi cara tar lebih aman untuk migrasi pertama.

## 3. Dump database lokal (PostgreSQL 17 MB, 32 tabel, 46 chunk RAG)

Di **PowerShell laptop**:

```powershell
cd "C:\Users\dell\Documents\batik gupala\batik-gupala-dashboard"
$env:PGPASSWORD = "postgres"
& "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" -U postgres -h localhost -p 5433 `
    -d batik_gupala -Fc -f batik_gupala.dump
scp -P 20137 batik_gupala.dump root@38.101.58.107:/opt/batik-gupala/
```

## 4. Jalankan stack & restore database

Di server:

```bash
cd /opt/batik-gupala/deploy

# Build + start db, api, ai, web (image AI ±3 GB, build pertama 5-15 menit)
docker compose up -d --build

# Tunggu db sehat
docker compose ps

# Restore data (seluruh tabel termasuk ai_knowledge_chunk & user login)
docker compose exec -T db pg_restore -U postgres -d batik_gupala \
    --no-owner --clean --if-exists < /opt/batik-gupala/batik_gupala.dump

docker compose restart api ai
```

Cek cepat di server:

```bash
curl -s http://127.0.0.1/api/health      # {"status":"success","data":{"database":"ok",...}}
curl -s http://127.0.0.1/api/health          # status API + koneksi database
```

Pemanasan model embedding (mengunduh ±472 MB ke volume `ai_data`, sekali saja):

```bash
docker compose exec ai python -c "import asyncio; from app.rag.retriever import retriever; print(len(asyncio.run(retriever.retrieve('tes'))))"
```

Uji dari laptop: buka `http://batikgupala.my.id` (sementara HTTP), login dengan akun
lama, lalu coba chat Gupala AI.

## 5. Pasang HTTPS (Let's Encrypt)

```bash
cd /opt/batik-gupala/deploy
docker run --rm \
  -v "$PWD/certbot/www:/var/www/certbot" \
  -v "$PWD/certbot/conf:/etc/letsencrypt" \
  certbot/certbot certonly --webroot -w /var/www/certbot \
  -d batikgupala.my.id -d www.batikgupala.my.id \
  --email EMAIL_ANDA --agree-tos --no-eff-email

cp nginx/default.ssl.conf nginx/active.conf
docker compose restart web
```

Perpanjangan otomatis (crontab `crontab -e`):

```
0 3 * * * docker run --rm -v /opt/batik-gupala/deploy/certbot/www:/var/www/certbot -v /opt/batik-gupala/deploy/certbot/conf:/etc/letsencrypt certbot/certbot renew --webroot -w /var/www/certbot --quiet && docker compose -f /opt/batik-gupala/deploy/docker-compose.yml exec -T web nginx -s reload
```

## 6. Backup harian

```bash
crontab -e
# tambahkan:
30 2 * * * /opt/batik-gupala/deploy/backup-db.sh >> /var/log/gupala-backup.log 2>&1
```

File dump tersimpan di `/opt/batik-gupala/deploy/backups/` (14 hari terakhir).

## 7. Update aplikasi berikutnya

```powershell
# laptop: kirim ulang kode yang berubah (contoh hanya folder AI)
tar --exclude=node_modules --exclude=.venv --exclude=__pycache__ -czf ai-update.tgz batik-gupala-ai
scp -P 20137 ai-update.tgz root@38.101.58.107:/opt/
```

```bash
# server
tar -xzf /opt/ai-update.tgz -C /opt/batik-gupala
cd /opt/batik-gupala/deploy
docker compose up -d --build ai
```

Untuk perubahan `batik-gupala-api` / `batik-gupala-app`, kirim foldernya lalu
`docker compose up -d --build api web`.

## 8. Checklist selesai migrasi

- [ ] `https://batikgupala.my.id` terbuka dan login berhasil
- [ ] Data pesanan/produk/laporan tampil (dari PostgreSQL di VPS)
- [ ] `https://batikgupala.my.id/api/health` → `database: ok`
- [ ] `https://batikgupala.my.id/api/ai/chat` tanpa login → `401`, `/ai/health` → `404`
- [ ] Chat AI: "Berapa revenue Oktober 2026?" → **Rp85.931.755**
- [ ] Impor file Excel/CSV dari dashboard masuk ke PostgreSQL VPS (`riwayat_impor` bertambah)
- [ ] Sertifikat HTTPS aktif, auto-renew terpasang
- [ ] Backup harian jalan (`backups/*.dump` terbentuk)
- [ ] Setelah yakin stabil, database lokal boleh dihentikan (jangan dihapus dulu)

## Catatan

- `deploy/.env` berisi rahasia (password DB, secret auth, 7 kunci Gemini, kunci Dattio)
  — jangan di-commit; sudah masuk `deploy/.gitignore`.
- `AI_SERVICE_KEY` terisi kunci acak 64 karakter di `deploy/.env`: widget memanggil `/api/ai/*` (wajib login), lalu Express meneruskan ke layanan AI dengan header `X-Internal-Key`. Nginx menolak `/ai/*` langsung (404).
- RAM terpakai perkiraan: `ai` ±0,9–1,5 GB, `db` ±0,2 GB, `api` ±0,1 GB, `web` ±0,02 GB
  → total ±1,8 GB dari 4 GB.
