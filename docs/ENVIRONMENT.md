# Environment variables

All configuration comes from environment variables. The backend and the bot also read a `.env` file in the project root; Docker Compose reads the same file. Start from [`.env.example`](../.env.example).

**Secrets:**
- These are secrets: `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, `TELEGRAM_BOT_TOKEN` and `DJANGO_SUPERADMIN_PASSWORD`.
- Never commit `.env`; `.gitignore` already excludes it. Never paste these values into the frontend: the frontends receive no secrets at all.

## Required in production

| Variable | Example | Notes |
|---|---|---|
| `DOMAIN` | `shop.example.uz` | Used by nginx for the server name and TLS certificate path |
| `DJANGO_SECRET_KEY` | 50+ random chars | Startup fails without it when `DJANGO_DEBUG=false` |
| `DJANGO_ALLOWED_HOSTS` | `shop.example.uz` | Comma-separated |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://shop.example.uz` | Needed for dashboard logins and changes |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | | Also used to initialise the `db` container |
| `TELEGRAM_BOT_TOKEN` | from @BotFather | Verifies Mini App `initData` and sends notifications. Without it, every customer request is rejected. |
| `MINIAPP_URL` | `https://shop.example.uz/` | Must be HTTPS. Used for the bot's buttons and links in notifications. |
| `DJANGO_SUPERADMIN_USERNAME`, `DJANGO_SUPERADMIN_PASSWORD` | | First dashboard account. It is created only if missing and never overwritten. |

## Optional

| Variable | Default | Notes |
|---|---|---|
| `DJANGO_DEBUG` | `false` | Never `true` in production |
| `ADMIN_URL` | empty | Dashboard link used in staff notifications |
| `CORS_ALLOWED_ORIGINS` | empty | Only if a frontend is hosted on another origin |
| `DJANGO_ADMIN_ENABLED` | same as `DJANGO_DEBUG` | Django's built-in admin at `/django-admin/`. Keep off in production; nginx also blocks it. |
| `REDIS_URL` | empty | Shared cache for rate limits across gunicorn workers. Compose sets it. |
| `POSTGRES_HOST`, `POSTGRES_PORT` | `localhost`, `5432` | Compose overrides them to `db:5432` |
| `POSTGRES_CONN_MAX_AGE` | `60` | Persistent DB connections, in seconds |
| `TIME_ZONE` | `Asia/Tashkent` | Order numbers and analytics days use it |
| `MEDIA_ROOT` | `backend/media` | Compose uses the `media` volume |
| `MAX_IMAGE_UPLOAD_BYTES` | `10485760` | Per image |
| `TELEGRAM_INIT_DATA_MAX_AGE` | `86400` | Seconds a Mini App launch stays valid |
| `TELEGRAM_API_BASE` | `https://api.telegram.org` | Only for a local Bot API server |
| `STAFF_SESSION_AGE` | `43200` | Dashboard session length, in seconds |
| `NUM_PROXIES` | `0` | Reverse proxies in front of Django. It is used to read the client IP for rate limits. Compose sets `1`. |
| `THROTTLE_ANON` / `THROTTLE_USER` | `120/min` / `300/min` | General API limits |
| `THROTTLE_ORDER_CREATE` | `10/min` | Checkout submissions per customer |
| `THROTTLE_ADMIN_LOGIN` | `5/min` | Dashboard login attempts per IP |
| `THROTTLE_UPLOAD` | `60/min` | Image uploads per staff member |
| `SECURE_SSL_REDIRECT` | `true` when not debugging | |
| `SECURE_HSTS_SECONDS` | `2592000` | Raise it once HTTPS is confirmed stable |
| `LOG_LEVEL` | `INFO` | Logs are JSON when `DJANGO_DEBUG=false` |
| `STORE_NAME` | `MACBOOKUZ` | Bot fallback before store settings load |
| `BACKEND_INTERNAL_URL` | `http://localhost:8000` | Bot → API. Compose sets `http://backend:8000`. |

## Development only

| Variable | Notes |
|---|---|
| `ALLOW_DEV_AUTH` | Lets the Mini App run in a browser as a demo customer. Django **refuses to start** if this is on while `DJANGO_DEBUG=false`. |
| `DEV_TELEGRAM_USER_ID` | Telegram id used for that demo customer |
| `RUN_MIGRATIONS` | Docker only: `1` on the `backend` container |

## Store information is not configured here

Phone numbers, address, working hours, delivery fee, delivery/pickup/warranty texts, the currency label and the staff order group are edited by a super admin in **Dashboard → Sozlamalar** (Settings). They are stored in the database, so they can change without a deploy.
