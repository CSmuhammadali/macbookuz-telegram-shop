# Local development

## Requirements

- Python 3.12
- Node.js 22 and npm
- PostgreSQL 15 or newer (16, 17 and 18 also work)
- Redis (optional): without it, Django uses an in-process cache
- Docker (only for the production-like stack)

## 1. Configuration

```bash
cp .env.example .env
```

For local work, set at least:

```dotenv
DJANGO_DEBUG=true
ALLOW_DEV_AUTH=true                      # lets the Mini App run in a normal browser (see below)
DJANGO_SECRET_KEY=any-long-random-string
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:5173,http://localhost:5174
POSTGRES_DB=macbookuz
POSTGRES_USER=<your local postgres user>
POSTGRES_PASSWORD=<its password>
POSTGRES_HOST=localhost
DJANGO_SUPERADMIN_USERNAME=admin
DJANGO_SUPERADMIN_PASSWORD=<10+ characters>
```

Create the database once:

```bash
createdb macbookuz
```

## 2. Backend

```bash
cd backend
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py ensure_superadmin     # dashboard login from DJANGO_SUPERADMIN_*
.venv/bin/python manage.py seed_demo             # optional demo catalog (marked DEMO)
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

The API is now at `http://127.0.0.1:8000/api/v1/`, and its health check is at `/api/v1/health/`.

### Demo data

The commands below each run from `backend/`.

Create the base categories and attributes plus the demo products and banners:

```bash
.venv/bin/python manage.py seed_demo
```

Recreate the demo data:

```bash
.venv/bin/python manage.py seed_demo --reset
```

Create only categories and attributes, without products:

```bash
.venv/bin/python manage.py seed_demo --structure-only
```

Delete every `is_demo` product and banner. Real data is never touched:

```bash
.venv/bin/python manage.py purge_demo
```

### Notifications worker

Telegram messages are queued in the database and sent by a separate process. These are new-order alerts to staff and status updates to customers. Run it from `backend/`, in its own terminal, when you want messages actually sent; it needs `TELEGRAM_BOT_TOKEN`:

```bash
.venv/bin/python manage.py notifications_worker
```

## 3. Mini App

```bash
cd miniapp
npm install
npm run dev            # http://localhost:5173  (proxies /api and /media to :8000)
```

**Outside Telegram:**
- In development, with `DJANGO_DEBUG=true` and `ALLOW_DEV_AUTH=true`, the app signs in as a fixed demo customer (`DEV_TELEGRAM_USER_ID`). Telegram-only features fall back to in-page buttons and browser dialogs: the native back and main buttons, haptics and phone sharing.
- In production this fallback does not exist. Every API request must carry Telegram `initData`, which the backend verifies.

**Inside Telegram:** the Mini App URL must be HTTPS. Two options:
- Expose the dev server with a tunnel and set it as the bot's Mini App URL (see [BOT_SETUP.md](BOT_SETUP.md)). The tunnel's origin must be added to `DJANGO_CSRF_TRUSTED_ORIGINS` / `DJANGO_ALLOWED_HOSTS` as needed.
- Test on a staging server.

## 4. Dashboard

```bash
cd admin
npm install
npm run dev            # http://localhost:5174/dashboard/
```

Log in with the `DJANGO_SUPERADMIN_*` account. Create other staff in **Xodimlar** (Staff).

## 5. Bot

```bash
cd bot
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python main.py
```

The bot runs in long-polling mode. It needs:
- `TELEGRAM_BOT_TOKEN`
- `MINIAPP_URL`, which must be `https://…`
- `BACKEND_INTERNAL_URL`, default `http://localhost:8000`

Use a **separate test bot** for development. Only one process can poll a given bot token at a time.

## Tests

Run each suite from the folder named in its comment.

Backend, from `backend/` (needs PostgreSQL; pytest creates and drops its own test database):

```bash
.venv/bin/pytest
```

Bot, from `bot/`:

```bash
.venv/bin/pytest
```

Mini App, from `miniapp/` — unit and journey tests (Vitest + Testing Library):

```bash
npm test
```

Mini App type check:

```bash
npx tsc -p .
```

Dashboard, from `admin/` — API client, login and role tests:

```bash
npm test
```

Dashboard type check:

```bash
npx tsc -p .
```

Production settings check, from `backend/`, without a real `.env`:

```bash
DJANGO_DEBUG=false ALLOW_DEV_AUTH=false DJANGO_SECRET_KEY=$(python3 -c "import secrets;print(secrets.token_urlsafe(50))") \
  DJANGO_ALLOWED_HOSTS=shop.example.uz .venv/bin/python manage.py check --deploy
```

What the suites cover:
- **Backend:**
  - Telegram initData verification: valid, tampered, expired and missing data
  - the cart, checkout, stock reservation and idempotency
  - order status transitions and notifications
  - role permissions on every admin area, audit logging, uploads and rate limits
- **Frontend journeys:** browsing a product and choosing a configuration, adding to cart, an empty cart, an unknown product, the screen shown outside Telegram, staff login, and role-based navigation and route guards.

## Migrations

After changing a model, run from `backend/`.

Create the migration:

```bash
.venv/bin/python manage.py makemigrations
```

Check it before committing:

```bash
.venv/bin/python manage.py makemigrations --check --dry-run
```

Apply it:

```bash
.venv/bin/python manage.py migrate
```

In Docker, the `backend` container applies migrations automatically on start (`RUN_MIGRATIONS=1`). The `worker` never does.

## Project layout

```
backend/            Django project (config/) and apps/:
  accounts/         staff users and roles
  customers/        Telegram customers and initData authentication
  catalog/          categories, attributes, products, variants, images
  inventory/        stock levels and movement history
  cart/  orders/    server-side cart, checkout, order lifecycle
  promotions/       home-page banners
  notifications/    queued Telegram messages + worker
  analytics/        dashboard statistics
  staff/            dashboard API, permissions, audit log
  core/             store settings, errors, pagination, logging
miniapp/src/        app/ (router, layout) features/ (screens) components/ services/ i18n/ lib/
admin/src/          app/ (auth, layout, router) pages/ components/ lib/
bot/                main.py, handlers/, keyboards/, services/
infrastructure/     docker/, nginx/, scripts/ (backup, restore)
```
