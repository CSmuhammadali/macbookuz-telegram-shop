# Dashboard guide

The dashboard is at `https://<domain>/dashboard/`. Its interface is in Uzbek; menu names are given below as *Uzbek (English)*.

## First login

1. The first super admin is created from `DJANGO_SUPERADMIN_USERNAME` / `DJANGO_SUPERADMIN_PASSWORD` when the backend starts.
2. Log in and change the password right away with the key icon at the bottom of the sidebar. You can then remove the password from `.env`, because it is never re-applied to an existing user.
3. In **Xodimlar (Staff)**, create an account for each person. Do not share accounts: the audit log records who did what.

## Roles

Every permission is checked by the API, not only hidden in the menu.

| | Super admin | Manager | Operator |
|---|---|---|---|
| Dashboard | ✓ with revenue | ✓ with revenue | ✓ without money figures |
| Orders: view, change status, notes | ✓ | ✓ | ✓ |
| Customers: view | ✓ | ✓ | ✓ |
| Customers: block / unblock | ✓ | ✓ | — |
| Catalog: view | ✓ | ✓ | ✓ |
| Products, variants, images, categories, attributes | ✓ | ✓ | — |
| Stock changes | ✓ | ✓ | — |
| Banners | ✓ | ✓ | — |
| Settings | edit | view | view |
| Staff accounts | ✓ | — | — |
| Audit log | ✓ | — | — |

Rules:
- You cannot change your own role or deactivate yourself.
- The last active super admin cannot be demoted or deactivated.
- Staff are never deleted, only deactivated, so their history stays readable.

## Before launch: Sozlamalar (Settings)

Fill in only what is true for the business. An empty field is hidden from customers; nothing is shown as a placeholder.

- **Contacts:** phones, Telegram support username, address, map link, working hours.
- **Delivery:**
  - turn delivery and pickup on or off
  - delivery fee: an empty fee shows "agreed with the manager"; `0` shows "free"
  - the texts customers see at checkout
- **Warranty text** for product pages.
- **Buyurtmalar guruhi (Orders group, chat ID):** where new-order alerts go (see [BOT_SETUP.md](BOT_SETUP.md)).
- **Low stock threshold:** when the "few left" badge appears. **Per-item maximum:** how many of one item fit in a cart.

## Building the catalog

1. **Xususiyatlar (Attributes):** the dimensions variants differ by, e.g. *Chip*, *Operativ xotira*, *SSD*, *Rang*.
   - Use type **Rang (Colour)** for colours to get swatches and colour-specific photos.
   - Mark the attributes customers should filter by.
2. **Kategoriyalar (Categories):** order them with the arrows; that is the order in the app. A category with products cannot be deleted; deactivate it instead.
3. **Mahsulotlar → Yangi mahsulot (Products → New product):**
   1. Enter the name, short description, description, category and specs. The *Русский* tab holds the Russian texts; empty Russian fields fall back to Uzbek.
   2. Save, then add **variants**. A variant is one sellable configuration with its own SKU, price, old price (for a discount), condition (new or used), warranty months and stock. Two variants cannot have the same configuration.
   3. Upload **images**:
      - JPG, PNG or WEBP, up to 10 MB; the server converts them to WEBP and strips metadata.
      - The first image is the main one.
      - Link an image to a colour so it shows when that colour is selected.
   4. Use **Tavsiya / Yangi / Xit** (Featured / New / Hit) to place it on the home page.
4. **Bannerlar (Banners):** home carousel slides that link to a product, a category or an `https://` URL, with optional start and end times.

A product is visible to customers only when all of these hold:
- the product is active
- its category is active
- it has at least one active variant

## Stock

- Click **Zaxira (Stock)** on a variant to set the quantity, with an optional note.
- Click the stock badge to see the full movement history: manual changes, orders, cancellations and who made each.
- Placing an order reserves stock immediately. Cancelling it returns the stock once.
- Two customers can never buy the last unit at the same time: the database refuses negative stock.

## Order workflow

```
NEW ──► CONFIRMED ──► PROCESSING ──► READY ──► COMPLETED
  └──────────┴────────────┴────────────┴──► CANCELLED (reason required)
```

1. A new order appears with a badge in the menu (refreshed every minute) and as a message in the orders group.
2. Call the customer (the phone is on the order) and agree payment and delivery. Then press **Tasdiqlash** (Confirm).
3. Move the order forward as it is prepared. Each change sends the customer a Telegram message in the language they ordered in.
4. **Ichki izohlar (Internal notes)** are for staff only. The **Tarix (History)** shows every status change, who made it and when.
5. A customer can cancel their own order only while it is **NEW**.

## Customers

Customers are created automatically when they open the Mini App. Their identity comes from Telegram's signed launch data and cannot be typed in. A blocked customer cannot use the store or place orders; existing orders stay.

## Audit log

**Audit jurnali (Audit log)** lists every important action with the staff member, time, IP and before/after values. These include logins, price changes, stock changes, status changes, settings, staff changes and deletions. Entries cannot be edited.
