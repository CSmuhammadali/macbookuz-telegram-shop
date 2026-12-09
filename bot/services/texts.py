from html import escape


def welcome(first_name: str, store_name: str) -> str:
    name = escape(first_name) if first_name else "mehmon"
    return (
        f"Assalomu alaykum, {name}!\n\n"
        f"<b>{escape(store_name)}</b> — MacBook va Apple texnikasi do'koni.\n\n"
        "Do'konni ochib, modellarni ko'ring, kerakli konfiguratsiyani tanlang va buyurtma bering. "
        "Buyurtmadan so'ng menejerimiz siz bilan bog'lanib, to'lov va yetkazib berishni kelishib oladi."
    )


def support(info: dict, store_name: str) -> str:
    lines = [f"<b>{escape(info.get('store_name') or store_name)} — yordam</b>", ""]
    if info.get("phone"):
        lines.append(f"Telefon: {escape(info['phone'])}")
    if info.get("phone_secondary"):
        lines.append(f"Qo'shimcha telefon: {escape(info['phone_secondary'])}")
    if info.get("support_username"):
        lines.append(f"Telegram: @{escape(info['support_username'])}")
    if info.get("address"):
        lines.append(f"Manzil: {escape(info['address'])}")
    if info.get("working_hours"):
        lines.append(f"Ish vaqti: {escape(info['working_hours'])}")
    if len(lines) == 2:
        lines.append("Savollaringizni shu chatga yozib qoldiring — menejerlarimiz javob berishadi.")
    return "\n".join(lines)


FALLBACK = "Mahsulotlarni ko'rish va buyurtma berish uchun «Do'konni ochish» tugmasini bosing."
CONTACT_THANKS = "Rahmat! Telefon raqamingiz qabul qilindi."
