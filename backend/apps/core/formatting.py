def format_money(amount: int | None, label: str = "so'm") -> str:
    if amount is None:
        return "—"
    grouped = f"{int(amount):,}".replace(",", " ")
    return f"{grouped} {label}".strip()
