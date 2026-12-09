#!/usr/bin/env bash
# Nightly backup: PostgreSQL dump + uploaded media, with rotation.
#
#   ./infrastructure/scripts/backup.sh               # writes to ./backups
#   BACKUP_DIR=/srv/backups KEEP_DAYS=30 ./infrastructure/scripts/backup.sh
#
# Cron example (03:30 every night):
#   30 3 * * * cd /srv/macbookuz && ./infrastructure/scripts/backup.sh >> /var/log/macbookuz-backup.log 2>&1
#
# Copy the backup directory off the server too (rsync, object storage): a backup kept only
# on the same disk does not survive losing that disk.
set -euo pipefail

cd "$(dirname "$0")/../.."

BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"
umask 077

db_file="$BACKUP_DIR/db-$STAMP.dump"
media_file="$BACKUP_DIR/media-$STAMP.tar.gz"

echo "[$(date -Is)] dumping database"
# Custom format: compressed, and restorable table by table with pg_restore.
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner' > "$db_file.partial"
mv "$db_file.partial" "$db_file"

echo "[$(date -Is)] archiving media"
docker compose exec -T backend tar -C /app -czf - media > "$media_file.partial"
mv "$media_file.partial" "$media_file"

# A dump that is suspiciously small usually means the command failed silently.
if [ "$(wc -c < "$db_file")" -lt 1024 ]; then
  echo "Database dump is smaller than 1 KB, check it: $db_file" >&2
  exit 1
fi

echo "[$(date -Is)] removing backups older than $KEEP_DAYS days"
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'media-*.tar.gz' \) -mtime +"$KEEP_DAYS" -print -delete

echo "[$(date -Is)] done: $db_file, $media_file"
