const NBSP = " ";

export function formatNumber(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

export function formatMoney(value: number | null | undefined, label = "so‘m"): string {
  if (value === null || value === undefined) return "—";
  return `${formatNumber(value)}${NBSP}${label}`;
}

const MONTHS = {
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
};

export function formatDate(iso: string, lang: "uz" | "ru" = "uz", withTime = false): string {
  const date = new Date(iso);
  const day = date.getDate();
  const month = MONTHS[lang][date.getMonth()];
  const base = lang === "uz" ? `${day}-${month}, ${date.getFullYear()}` : `${day} ${month} ${date.getFullYear()}`;
  if (!withTime) return base;
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${base}, ${hh}:${mm}`;
}

/** Display +998901234567 as +998 90 123 45 67. */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("998")) {
    return `+998 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10, 12)}`;
  }
  return phone;
}

/** Light input mask while typing an Uzbek number; keeps other formats untouched. */
export function maskPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!raw.trim()) return "";
  if (!digits.startsWith("998")) return raw.startsWith("+") ? `+${digits}` : raw.replace(/[^\d+ ]/g, "");
  const rest = digits.slice(3, 12);
  const parts = [rest.slice(0, 2), rest.slice(2, 5), rest.slice(5, 7), rest.slice(7, 9)].filter(Boolean);
  return ["+998", ...parts].join(" ");
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 9) return true;
  if (digits.startsWith("998")) return digits.length === 12;
  return phone.trim().startsWith("+") && digits.length >= 10 && digits.length <= 15;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}
