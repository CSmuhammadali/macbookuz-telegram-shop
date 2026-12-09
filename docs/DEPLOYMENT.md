# Deployment

The bundled setup runs everything on one Linux server with Docker Compose:

```
                    ┌──────────── web (nginx, :80/:443) ─────────────┐
Telegram / browser ─┤ /            → Mini App (static)               │
                    │ /dashboard/  → staff dashboard (static)         │
                    │ /media/      → uploaded images (read-only)      │
                    │ /api/        → backend:8000                     │
                    └─────────────────────────────────────────────────┘
backend (gunicorn + Django) ── db (PostgreSQL 17) ── redis (cache, rate limits)
worker  (notifications_worker: sends queued Telegram messages)
bot     (aiogram, long polling)
```

## 1. Server

These steps were written for, but not run on, Ubuntu 24.04, 2 vCPU / 2 GB RAM or more.

1. Install Docker Engine and the Compose plugin.
2. Open ports 80 and 443 only. Do not expose 5432, 6379 or 8000: the database, Redis and backend are reachable only inside the Compose network.
3. Point the domain's DNS `A` record to the server.

```bash
git clone <your repository> /srv/macbookuz && cd /srv/macbookuz
cp .env.example .env && chmod 600 .env
```

Then edit `.env`: fill in every variable in "Required in production" in [ENVIRONMENT.md](ENVIRONMENT.md).

## 2. TLS certificate (Let's Encrypt)

nginx expects the certificate at `infrastructure/certbot/conf/live/$DOMAIN/`. Issue it once, before the first start, with the standalone mode while port 80 is still free:

```bash
mkdir -p infrastructure/certbot/conf infrastructure/certbot/www
```

```bash
docker run --rm -p 80:80 -v "$PWD/infrastructure/certbot/conf:/etc/letsencrypt" \
  certbot/certbot certonly --standalone -d shop.example.uz --agree-tos -m you@example.uz --no-eff-email
```

To renew it later without downtime, use the webroot nginx already serves. Run it monthly, for example from cron:

```bash
docker run --rm -v "$PWD/infrastructure/certbot/conf:/etc/letsencrypt" -v "$PWD/infrastructure/certbot/www:/var/www/certbot" \
  certbot/certbot renew --webroot -w /var/www/certbot && docker compose exec web nginx -s reload
```

## 3. Start

```bash
docker compose up -d --build
```

```bash
docker compose ps
```

```bash
docker compose logs -f backend
```

On start, the `backend` container:
- applies migrations
- creates the first super admin from `DJANGO_SUPERADMIN_*`
- starts gunicorn

Check the deployment:

```bash
curl -fsS https://shop.example.uz/api/v1/health/
```

Then open `https://shop.example.uz/dashboard/`.

Optionally load the demo catalog to try the screens, and remove it before launch:

```bash
docker compose exec backend python manage.py seed_demo
```

```bash
docker compose exec backend python manage.py purge_demo
```

For a real catalog, run `seed_demo --structure-only` (base categories and attributes only) or start from empty.

## 4. Telegram

Follow [BOT_SETUP.md](BOT_SETUP.md):
- set the Mini App URL in @BotFather
- add the bot to the staff order group
- enter that group's id in **Dashboard → Sozlamalar**

## 5. Backups

`infrastructure/scripts/backup.sh` writes two files and deletes backups older than `KEEP_DAYS` (14 by default):
- a compressed PostgreSQL dump (`db-*.dump`)
- an archive of uploaded images (`media-*.tar.gz`)

Run it nightly:

```cron
30 3 * * * cd /srv/macbookuz && ./infrastructure/scripts/backup.sh >> /var/log/macbookuz-backup.log 2>&1
```

Copy `backups/` off the server as well, for example with rsync to another machine or with S3-compatible storage. A backup kept on the same disk is lost with that disk.

To restore, the script asks you to type `RESTORE` and replaces the live database:

```bash
./infrastructure/scripts/restore.sh backups/db-YYYYMMDD-HHMMSS.dump backups/media-YYYYMMDD-HHMMSS.tar.gz
```

Test a restore on a staging copy before launch, then every few months.

## 6. Updates

Pull the new code:

```bash
git pull
```

Rebuild and restart; migrations run automatically:

```bash
docker compose up -d --build
```

Remove old images:

```bash
docker image prune -f
```

Take a backup before any update that contains migrations.

## Security in this setup

- HTTPS only:
  - nginx redirects HTTP to HTTPS and sends HSTS
  - Django also enforces secure cookies and the HTTPS redirect when `DJANGO_DEBUG=false`
- Content-Security-Policy headers:
  - the dashboard cannot be framed
  - the Mini App can be framed only by Telegram's web clients
  - `/media/` serves only image extensions, with a sandboxing CSP
- Rate limits:
  - at nginx: per IP, with a stricter limit on dashboard login
  - in Django: per customer or staff member and per endpoint, backed by Redis
- Containers run as non-root users. The database and Redis are not published to the host.
- The Django built-in admin is disabled, and `/django-admin/` returns 404 at nginx.
- Logs are JSON, with a request id; they never include `initData`, tokens or passwords.

## Launch checklist

- [ ] `.env` has a unique `DJANGO_SECRET_KEY`, strong DB password, real `TELEGRAM_BOT_TOKEN`, `DJANGO_DEBUG=false`, `ALLOW_DEV_AUTH=false`
- [ ] `docker compose exec backend python manage.py check --deploy` reports no issues
- [ ] HTTPS works and `http://` redirects
- [ ] Super admin logged in and changed the initial password; staff accounts created with the right roles
- [ ] Settings filled: phones, address, working hours, delivery fee or "agreed by phone", warranty text, support username, order group id
- [ ] Demo data removed (`purge_demo`), real products, prices and stock entered
- [ ] Bot `/start` opens the Mini App inside Telegram (iOS, Android and Desktop)
- [ ] A test order arrives in the staff group, and the customer receives a status update
- [ ] Nightly backup runs, a copy leaves the server, and a test restore succeeded
