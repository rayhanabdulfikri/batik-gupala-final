#!/usr/bin/env bash
# Backup harian database PostgreSQL (format custom, bisa di-restore dengan pg_restore).
# Pasang di crontab server, mis. tiap hari 02:30 WIB:
#   30 2 * * * /opt/batik-gupala/deploy/backup-db.sh >> /var/log/gupala-backup.log 2>&1
set -euo pipefail

cd "$(dirname "$0")"
mkdir -p backups

STAMP="$(date +%F_%H%M)"
FILE="backups/batik_gupala_${STAMP}.dump"

docker compose exec -T db pg_dump -U postgres -d batik_gupala -Fc > "$FILE"
echo "[$(date -Is)] backup selesai: $FILE ($(du -h "$FILE" | cut -f1))"

# Simpan 14 hari terakhir.
find backups -name 'batik_gupala_*.dump' -mtime +14 -delete
