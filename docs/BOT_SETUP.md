# Telegram bot setup

## 1. Create the bot

1. In Telegram, open **@BotFather** → `/newbot`. Choose a name and a username.
2. Copy the token into `.env` as `TELEGRAM_BOT_TOKEN`. Treat it like a password:
   - Anyone with it can read the bot's messages and sign Mini App sessions.
   - If it leaks, revoke it in BotFather (`/revoke`) and update `.env`.
3. Use a separate bot for development and testing.

## 2. Mini App

In BotFather:
- `/mybots` → your bot → **Bot Settings** → **Configure Mini App** → **Enable Mini App**, and enter `https://<domain>/`. This is the same as `MINIAPP_URL`.
- Optionally set the **Menu Button** to the same URL, so the button beside the message field opens the store.
- Optionally `/setdescription`, `/setabouttext` and `/setuserpic` for the bot profile.

The bot registers its own commands on start:

| Command | Action |
|---|---|
| `/start` | Welcome message with an **Open store** button and a reply keyboard |
| `/orders` | Opens *My orders* in the Mini App |
| `/help` | Support contacts from **Dashboard → Settings** |

The Mini App also understands deep links. In each one, the part after `startapp=` is passed to the app:

| Link | Opens |
|---|---|
| `https://t.me/<bot>?startapp=product_<slug>` | That product |
| `https://t.me/<bot>?startapp=order_<number>` | That order |
| `https://t.me/<bot>?startapp=orders` | My orders |

## 3. Staff order group

1. Create a private Telegram group for staff and add the bot to it.
2. Find the group's chat id:
   1. Temporarily add **@RawDataBot** (or a similar bot), or forward a group message to it.
   2. Note the id; groups start with `-100…`.
   3. Remove that bot.
3. Paste the id into **Dashboard → Sozlamalar → Buyurtmalar guruhi** (Settings → Orders group).

Each new order then posts a summary: number, items, total, customer, phone and delivery. It includes a button to the order in the dashboard when `ADMIN_URL` is set. If the field is empty, no staff alert is sent; orders still appear in the dashboard.

## 4. Customer notifications

When staff change an order's status, the customer receives a message in the language they used. The message has a button back to the order.

The messages are queued in the database and sent by the **worker** process (`manage.py notifications_worker`, the `worker` container):
- Failed sends are retried with backoff.
- Telegram's rate limits are respected.
- If a customer blocked the bot, the message is marked failed rather than retried forever.

## Running

- Production: the `bot` and `worker` containers in Docker Compose.
- Development: `cd bot && .venv/bin/python main.py`, and `manage.py notifications_worker` in `backend/`.

The bot uses long polling, so it needs no public webhook URL. Only one process may poll a token at a time, so do not run the development bot with the production token.
