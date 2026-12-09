import { useMemo } from "react";

import { useI18n } from "../../i18n";
import { telegram } from "../../services/telegram";
import type { AttributeGroup, Variant } from "../../types/api";
import { buildDimensions, optionState, pickVariant, variantSignature } from "../../lib/variants";
import styles from "./VariantSelector.module.css";

export function VariantSelector({ variants, attributes, selected, onSelect }: {
  variants: Variant[];
  attributes: AttributeGroup[];
  selected: Variant;
  onSelect: (variant: Variant) => void;
}) {
  const { t } = useI18n();
  const dims = useMemo(
    () =>
      buildDimensions(variants, attributes, {
        condition: t("product.condition"),
        warranty: t("product.warranty"),
        conditionName: (c) => t(`condition.${c}`),
        months: (n) => (n > 0 ? t("common.months", { n }) : t("common.noWarranty")),
      }),
    [variants, attributes, t],
  );
  const selection = variantSignature(selected, attributes);

  if (dims.length === 0) return null;

  return (
    <div className={styles.selector}>
      {dims.map((dim) => {
        const current = dim.options.find((o) => o.key === selection[dim.key]);
        return (
          <fieldset key={dim.key} className={styles.dimension}>
            <legend className={styles.legend}>
              {dim.label}
              {dim.kind === "color" && current && <span className={styles.current}>{current.label}</span>}
            </legend>
            <div className={dim.kind === "color" ? styles.swatches : styles.options}>
              {dim.options.map((option) => {
                const state = optionState(variants, attributes, dims, selection, dim.key, option.key);
                const choose = () => {
                  if (state === "selected") return;
                  const next = pickVariant(variants, attributes, dims, selection, dim.key, option.key);
                  if (next) {
                    telegram.haptic.select();
                    onSelect(next);
                  }
                };
                return dim.kind === "color" ? (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={state === "selected"}
                    aria-label={option.label}
                    title={option.label}
                    className={`${styles.swatch} ${styles[state]}`}
                    onClick={choose}
                  >
                    <span style={{ background: option.colorHex ?? "#ccc" }} />
                  </button>
                ) : (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={state === "selected"}
                    className={`${styles.option} ${styles[state]}`}
                    onClick={choose}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
