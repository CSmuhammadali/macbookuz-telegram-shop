import { useCallback } from "react";

import { useI18n } from "../i18n";
import { formatMoney } from "../lib/format";
import { useStore } from "../services/queries";

/** Formats amounts with the currency label configured in the dashboard. */
export function useMoney() {
  const { lang } = useI18n();
  const { data } = useStore();
  const label = data?.currency_label?.replace("'", "‘") || (lang === "ru" ? "сум" : "so‘m");
  return useCallback((value: number | null | undefined) => formatMoney(value, label), [label]);
}
