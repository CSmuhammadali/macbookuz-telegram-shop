from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.types import Message

from config import Config
from keyboards.main import MY_ORDERS, SUPPORT, main_menu, open_store_inline, support_inline
from services import texts
from services.store_api import StoreInfo


def build_router(config: Config, store: StoreInfo) -> Router:
    router = Router(name="common")

    @router.message(CommandStart())
    async def start(message: Message) -> None:
        first_name = message.from_user.first_name if message.from_user else ""
        await message.answer(texts.welcome(first_name, config.store_name), reply_markup=main_menu(config.miniapp_url))
        await message.answer("Do'kon shu yerda:", reply_markup=open_store_inline(config.miniapp_url))

    @router.message(Command("help", "support"))
    @router.message(F.text == SUPPORT)
    async def support(message: Message) -> None:
        info = await store.get()
        await message.answer(
            texts.support(info, config.store_name), reply_markup=support_inline(info.get("support_username"))
        )

    @router.message(Command("orders"))
    @router.message(F.text == MY_ORDERS)
    async def orders(message: Message) -> None:
        await message.answer("Buyurtmalaringiz holatini shu yerda kuzating:",
                             reply_markup=open_store_inline(config.miniapp_url, "/orders"))

    @router.message(F.contact)
    async def contact(message: Message) -> None:
        await message.answer(texts.CONTACT_THANKS)

    @router.message()
    async def fallback(message: Message) -> None:
        await message.answer(texts.FALLBACK, reply_markup=open_store_inline(config.miniapp_url))

    return router
