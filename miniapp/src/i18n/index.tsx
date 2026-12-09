import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { ru } from "./ru";
import { uz, type MessageKey } from "./uz";

export type Language = "uz" | "ru";
const DICTIONARIES = { uz, ru };
const STORAGE_KEY = "mbz.lang";

let current: Language = "uz";

export function getLanguage(): Language {
  return current;
}

export function detectLanguage(telegramLanguage?: string): Language {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "uz" || saved === "ru") return saved;
  // Uzbek is the store default; Russian only when the Telegram client is Russian.
  return telegramLanguage?.startsWith("ru") ? "ru" : "uz";
}

export function translate(lang: Language, key: MessageKey, vars?: Record<string, string | number>): string {
  let text: string = DICTIONARIES[lang][key] ?? uz[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

interface I18nValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ initial, children, onChange }: { initial: Language; children: ReactNode; onChange?: () => void }) {
  const [lang, setLangState] = useState<Language>(() => {
    current = initial;
    return initial;
  });
  const setLang = useCallback(
    (next: Language) => {
      current = next;
      localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = next;
      setLangState(next);
      onChange?.();
    },
    [onChange],
  );
  const value = useMemo<I18nValue>(
    () => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}

export type { MessageKey };
