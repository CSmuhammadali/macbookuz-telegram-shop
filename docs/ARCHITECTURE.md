# Architecture

## Data model

```
Category ─< Product ─< ProductVariant ─── Inventory (quantity, threshold)
               │            │  └─< StockMovement (delta, reason, actor, order)
               │            └─>< AttributeValue >── Attribute (TEXT | COLOR)
               └─< ProductImage (optional colour AttributeValue)

Customer (Telegram user) ─── Cart ─< CartItem ──> ProductVariant
Customer ─< Order ─< OrderItem (snapshot: name, label, SKU, price, warranty)
                 ├─< OrderEvent (status history, actor)
                 └─< OrderNote  (internal)

User (staff, role) ─< AuditLog
Banner, StoreSettings (single row), Notification (outgoing Telegram queue)
```

**Products and variants:**
- A product is described by a variant set.
- Each variant is one combination of attribute values, plus its condition, warranty, price, old price and stock.
- Nothing in the code knows about MacBooks: chips, memory and colours are ordinary attributes created in the dashboard.

**Money:**
- Money is stored as integer UZS (`PositiveBigIntegerField`), with no floats.
- Order items copy name, configuration, SKU, price and warranty at purchase time, so later catalog edits never change past orders.

**Order numbers:** `MZ-YYMMDD-NNNN`. They are unique, generated in a transaction and readable over the phone.

## API

| Prefix | Who | Authentication |
|---|---|---|
| `/api/v1/` | Mini App customers | `Authorization: tma <initData>` on every request |
| `/api/v1/admin/` | Staff dashboard | Django session cookie (`mbz_session`, HttpOnly) + CSRF token (`X-CSRFToken`) |
| `/api/v1/health/` | Monitoring | none |

**Conventions:**
- Errors always have the shape `{"error": {"code", "message", "details?"}}`. Validation errors use `code: "invalid"` and give field messages in `details`.
- Lists are paginated: `{count, page, pages, next, results}`.
- Messages are in Uzbek or Russian, following the request's `Accept-Language` (customers) or Uzbek (staff).

**Customer endpoints:**
- `store/`, `home/`, `categories/`, `products/` (filters, facets), `products/<slug>/`
- `me/`
- `cart/`, `cart/items/…`
- `orders/` (create; the body carries an `idempotency_key`), `orders/<number>/`, `orders/<number>/cancel/`

**Staff endpoints:**
- `auth/{csrf,login,logout,me,password}/`
- `analytics/overview/`
- `orders/…`, `customers/…`
- `products/…`, `variants/…`, `images/…`, `categories/…`, `attributes/…`
- `banners/…`, `settings/`, `staff/…`, `audit-logs/`

## Security design

### Telegram identity

1. The Mini App sends Telegram's raw `initData` string in a header with each request. It never sends a user id of its own.
2. The backend checks the signature with Telegram's documented procedure:
   1. `secret = HMAC_SHA256(key="WebAppData", msg=bot_token)`.
   2. `hash = HMAC_SHA256(key=secret, msg=data_check_string)`.
   3. The hash is compared in constant time.
3. Data older than `TELEGRAM_INIT_DATA_MAX_AGE` is rejected.
4. Only after the check passes is the `user` field read and the `Customer` created or updated. The Telegram id comes from the signed payload only.
5. Every customer query is scoped to that customer: carts, orders and profile. Another customer's order number returns 404.
6. The development shortcut (`Authorization: dev`) works only when both `DJANGO_DEBUG` and `ALLOW_DEV_AUTH` are on. Django refuses to start with `ALLOW_DEV_AUTH` and debug off.

Tests cover: valid, tampered, wrong-bot, expired and missing initData, and the dev shortcut being refused.

### Staff access

- Passwords are hashed with Django's default (PBKDF2) and need 10+ characters, checked by Django's validators.
- Login is throttled per IP: in Django, and also at nginx in production. Every login, success or failure, is audited.
- Sessions:
  - HttpOnly, SameSite=Lax cookies; Secure in production
  - they expire after `STAFF_SESSION_AGE`
  - deactivating a user ends their access on the next request
- Every admin view declares the permission it needs; the role → permission table lives in `apps/staff/permissions.py`. The dashboard hides what a role cannot do, but the API is the enforcement point. A test walks the full role matrix.
- Sensitive data is shown only to roles that need it:
  - operators see no revenue figures
  - customer phone numbers are visible only to staff
  - customers see only their own data

### Input and output

- All input passes DRF serializers with explicit fields, length limits and cross-field rules. Examples: old price must be higher than price, no duplicate configurations, and banner URLs must be `https://`.
- Images:
  - checked by decoding with Pillow, not by extension or content type
  - size-limited
  - re-encoded to WEBP, which drops metadata and any embedded payload
  - stored under random names
- Text is rendered by React, which escapes it, and never as raw HTML. Telegram messages escape user text before HTML formatting.
- Orders and stock:
  - Stock is reserved with row locks in one transaction, and a database constraint forbids negative stock.
  - A duplicate checkout submission with the same idempotency key returns the original order.

### Operations

- Secrets are only in environment variables. The frontends contain no secrets.
- Audit log of staff actions, with before/after values for prices, stock, statuses, roles and settings.
- HTTPS, HSTS, CSP, rate limits, non-root containers and backups: see [DEPLOYMENT.md](DEPLOYMENT.md).

## Frontends

| | Mini App | Dashboard |
|---|---|---|
| Routing | react-router, tab layout with safe-area bottom navigation | react-router, base `/dashboard/`, permission guards |
| Data | TanStack Query; optimistic cart updates with rollback | TanStack Query; polling for new orders |
| Language | Uzbek (default) and Russian dictionaries; picks Telegram's language on first launch, switchable in Profile | Uzbek |
| Telegram | theme, viewport, safe areas, BackButton, MainButton, haptics, phone sharing, confirm dialogs, with in-page fallbacks outside Telegram | — |

Adding a language to the Mini App:
1. Add a dictionary next to `miniapp/src/i18n/ru.ts`; it is typed against the Uzbek keys, so missing keys fail the build.
2. Add `_xx` fields for the catalog texts on the backend.
