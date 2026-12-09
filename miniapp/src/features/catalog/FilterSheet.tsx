import { useEffect, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Chip, Segmented, Toggle } from "../../components/ui/Controls";
import { Sheet } from "../../components/ui/Sheet";
import { useMoney } from "../../hooks/useMoney";
import { useI18n } from "../../i18n";
import { formatNumber } from "../../lib/format";
import { useFacets } from "../../services/queries";
import { FILTER_KEYS, toggleValue } from "./catalogParams";
import styles from "./Catalog.module.css";

type Draft = Record<(typeof FILTER_KEYS)[number], string>;

function draftFrom(params: URLSearchParams): Draft {
  return Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? ""])) as Draft;
}

export function FilterSheet({ open, onClose, params, onApply, category }: {
  open: boolean;
  onClose: () => void;
  params: URLSearchParams;
  onApply: (draft: Record<string, string>) => void;
  category?: string;
}) {
  const { t } = useI18n();
  const money = useMoney();
  const facets = useFacets(category);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(params));

  useEffect(() => {
    if (open) setDraft(draftFrom(params));
  }, [open, params]);

  const set = (key: keyof Draft, value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 12);
  const conditions = facets.data?.conditions ?? [];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("catalog.filters")}
      footer={
        <div className={styles.sheetActions}>
          <Button variant="secondary" onClick={() => setDraft(draftFrom(new URLSearchParams()))}>
            {t("common.reset")}
          </Button>
          <Button block onClick={() => onApply(draft)}>
            {t("catalog.show")}
          </Button>
        </div>
      }
    >
      <div className={styles.filterGroup}>
        <h3 className={styles.filterTitle}>{t("catalog.price")}</h3>
        {facets.data?.price_min != null && (
          <p className={styles.filterHint}>
            {money(facets.data.price_min)} — {money(facets.data.price_max)}
          </p>
        )}
        <div className={styles.priceRow}>
          <label className={styles.priceInput}>
            <span>{t("catalog.priceFrom")}</span>
            <input
              inputMode="numeric"
              value={draft.min_price ? formatNumber(Number(draft.min_price)) : ""}
              onChange={(e) => set("min_price", digits(e.target.value))}
              placeholder="0"
            />
          </label>
          <label className={styles.priceInput}>
            <span>{t("catalog.priceTo")}</span>
            <input
              inputMode="numeric"
              value={draft.max_price ? formatNumber(Number(draft.max_price)) : ""}
              onChange={(e) => set("max_price", digits(e.target.value))}
              placeholder="∞"
            />
          </label>
        </div>
      </div>

      <div className={styles.filterGroup}>
        <Toggle label={t("catalog.inStock")} checked={draft.in_stock === "true"} onChange={(v) => set("in_stock", v ? "true" : "")} />
        <Toggle label={t("catalog.discounted")} checked={draft.discounted === "true"} onChange={(v) => set("discounted", v ? "true" : "")} />
      </div>

      {conditions.length > 1 && (
        <div className={styles.filterGroup}>
          <h3 className={styles.filterTitle}>{t("catalog.condition")}</h3>
          <Segmented
            value={draft.condition}
            onChange={(v) => set("condition", v)}
            options={[{ value: "", label: t("common.all") }, ...conditions.map((c) => ({ value: c, label: t(`condition.${c}`) }))]}
          />
        </div>
      )}

      {facets.data?.attributes.map((attribute) => (
        <div key={attribute.id} className={styles.filterGroup}>
          <h3 className={styles.filterTitle}>{attribute.name}</h3>
          <div className={styles.chipWrap}>
            {attribute.values.map((value) => {
              const active = draft.values.split(",").includes(String(value.id));
              return (
                <Chip key={value.id} active={active} onClick={() => set("values", toggleValue(draft.values, value.id))}>
                  {attribute.kind === "COLOR" && value.color_hex && (
                    <span className={styles.swatch} style={{ background: value.color_hex }} />
                  )}
                  {value.value}
                </Chip>
              );
            })}
          </div>
        </div>
      ))}
    </Sheet>
  );
}
