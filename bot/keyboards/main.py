from aiogram.types import (
    InlineKeyboardButton, InlineKeyboardMarkup, KeyboardButton, ReplyKeyboardMarkup, WebAppInfo,
)

OPEN_STORE = "Do'konni ochish"
MY_ORDERS = "Buyurtmalarim"
SUPPORT = "Yordam"


def open_store_inline(miniapp_url: str, path: str = "") -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text=OPEN_STORE, web_app=WebAppInfo(url=f"{miniapp_url}{path}"))]]
    )


def main_menu(miniapp_url: str) -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=OPEN_STORE, web_app=WebAppInfo(url=miniapp_url))],
            [KeyboardButton(text=MY_ORDERS, web_app=WebAppInfo(url=f"{miniapp_url}/orders")),
             KeyboardButton(text=SUPPORT)],
        ],
        resize_keyboard=True,
        is_persistent=True,
    )


def support_inline(username: str | None) -> InlineKeyboardMarkup | None:
    if not username:
        return None
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="Menejerga yozish", url=f"https://t.me/{username}")]]
    )
