# MACBOOKUZ — Telegram Mini App store

A Telegram Mini App store for MacBooks and other Apple products, with a staff dashboard and a Telegram bot.
The catalog is generic: categories, attributes (chip, memory, colour, …) and variants are all managed from the dashboard, so nothing is tied to MacBooks.

| Part | Stack | Path |
|---|---|---|
| Customer Mini App | React 19 + TypeScript, Vite, TanStack Query | `miniapp/` |
| Staff dashboard | React 19 + TypeScript, Vite, TanStack Query | `admin/` (served at `/dashboard/`) |
| API | Django 5.2 + DRF, PostgreSQL, Redis | `backend/` |
| Bot | aiogram 3 | `bot/` |
| Deployment | Docker Compose, nginx, Let's Encrypt | `docker-compose.yml`, `infrastructure/` |

## What it does

**Customers (Mini App, Uzbek by default, Russian included):**
- home page with banners, recommended, popular, new and discounted products
- catalog with search, filters, sorting and availability
- product page with a gallery and a configuration picker (e.g. chip → memory → colour), specs and warranty
- a cart saved on the server, checkout (delivery or pickup, phone shared from Telegram), and order history with statuses

There is **no online payment**: payment is agreed with a manager after the order.

**Staff (dashboard):**
- analytics from real orders
- products, variants, images, discounts and stock (with movement history)
- categories, attributes and banners
- orders: status changes, internal notes, history and automatic customer notifications
- customers, staff with roles (Super admin / Manager / Operator), store settings and an audit log

**Bot:**
- `/start` opens the store
- `/orders` and `/help` show orders and support contacts
- new-order alerts go to the staff group, and customers get status updates

## Quick start (local development)

See **[docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md)**. In short:

```bash
cp .env.example .env        # then set DJANGO_DEBUG=true, ALLOW_DEV_AUTH=true, database credentials
cd backend && python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python manage.py migrate && .venv/bin/python manage.py seed_demo
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

```bash
cd miniapp && npm install && npm run dev      # http://localhost:5173
```

```bash
cd admin && npm install && npm run dev        # http://localhost:5174/dashboard/
```

## Documentation

| Document | Contents |
|---|---|
| [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md) | Install, run, demo data, tests, migrations |
| [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) | Every environment variable |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Server setup, HTTPS, Docker Compose, backups, updates |
| [docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) | First login, roles, filling the catalog, order workflow |
| [docs/BOT_SETUP.md](docs/BOT_SETUP.md) | BotFather, Mini App button, staff order group |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Data model, API, security design |

## Demo data

`manage.py seed_demo` creates a **demo** catalog so the screens can be tried. Every demo product and banner is marked `is_demo`:
- the dashboard shows a **DEMO** badge on it
- the demo prices, stock and specs are illustrative, not real offers

Remove them all with `manage.py purge_demo` before launch. Real products are never touched.

No business information (phone numbers, address, delivery fee, warranty terms) is invented. These fields stay empty until a super admin fills them in **Dashboard → Settings**, and empty fields are simply hidden from customers.

## Status

Automated tests cover the API, the bot and both frontends; see *Tests* in [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md). The production configuration passes `manage.py check --deploy`.

Before going live, do these on the real server (the checklist is in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#launch-checklist)):
- build the Docker images
- issue the TLS certificate
- test the bot with the real token
- do a test restore of a backup
