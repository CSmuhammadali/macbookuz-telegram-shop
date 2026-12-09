#!/bin/sh
set -e

# Only the API container runs migrations, so the worker never races it.
if [ "${RUN_MIGRATIONS:-0}" = "1" ]; then
  python manage.py migrate --noinput
  python manage.py ensure_superadmin
fi

exec "$@"
