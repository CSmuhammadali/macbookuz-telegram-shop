"""MACBOOKUZ Telegram bot: entry point to the Mini App and support channel.

Order notifications are delivered by the backend's notifications worker
(Bot API sendMessage), so they keep working even if this process restarts.
"""

import asyncio
import logging

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.types import BotCommand, MenuButtonWebApp, WebAppInfo

from config import load_config
from handlers.common import build_router
from services.store_api import StoreInfo


async def configure(bot: Bot, miniapp_url: str) -> None:
    await bot.set_my_commands(
        [
            BotCommand(command="start", description="Do'konni ochish"),
            BotCommand(command="orders", description="Buyurtmalarim"),
            BotCommand(command="help", description="Yordam va aloqa"),
        ]
    )
    await bot.set_chat_menu_button(menu_button=MenuButtonWebApp(text="Do'kon", web_app=WebAppInfo(url=miniapp_url)))


async def run() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")
    config = load_config()
    bot = Bot(config.token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dispatcher = Dispatcher()
    dispatcher.include_router(build_router(config, StoreInfo(config.backend_url)))
    await configure(bot, config.miniapp_url)
    await bot.delete_webhook(drop_pending_updates=False)
    await dispatcher.start_polling(bot, allowed_updates=dispatcher.resolve_used_update_types())


if __name__ == "__main__":
    asyncio.run(run())
