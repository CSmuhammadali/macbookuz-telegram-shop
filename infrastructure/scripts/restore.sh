#!/usr/bin/env bash
# Restore a backup made by backup.sh. This REPLACES the current database contents.
#
#   ./infrastructure/scripts/restore.sh backups/db-20261209-033000.dump [backups/media-20261209-033000.tar.gz]
#
# Test restores regularly on a staging copy: an untested backup is not a backup.
set -euo pipefail

cd "$(dirname "$0")/../.."

db_file="${1:?usage: restore.sh <db-dump> [media-archive]}"
media_file="${2:-}"

[ -f "$db_file" ] || { echo "Not found: $db_file" >&2; exit 1; }

read -r -p "This overwrites the live database with $db_file. Type RESTORE to continue: " answer
[ "$answer" = "RESTORE" ] || { echo "Cancelled."; exit 1; }

echo "Stopping app containers"
docker compose stop backend worker bot

echo "Restoring database"
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < "$db_file"

if [ -n "$media_file" ]; then
  [ -f "$media_file" ] || { echo "Not found: $media_file" >&2; exit 1; }
  echo "Restoring media"
  docker compose run --rm -T --no-deps --entrypoint sh backend -c 'tar -C /app -xzf -' < "$media_file"
fi

echo "Starting app containers"
docker compose up -d backend worker bot
echo "Restore finished."
