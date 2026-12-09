import type { ReactNode } from "react";

import { useI18n } from "../../i18n";
import type { StockStatus } from "../../types/api";
import styles from "./Badge.module.css";

type Tone = "brand" | "dark" | "neutral" | "success" | "warning" | "info" | "danger" | "outline";

export function Badge({ tone = "neutral", children, size = "md" }: { tone?: Tone; children: ReactNode; size?: "sm" | "md" }) {
  return <span className={`${styles.badge} ${styles[tone]} ${styles[size]}`}>{children}</span>;
}

export function StockIndicator({ status, compact }: { status: StockStatus; compact?: boolean }) {
  const { t } = useI18n();
  return (
    <span className={`${styles.stock} ${styles[`stock_${status}`]} ${compact ? styles.compact : ""}`}>
      <span className={styles.stockDot} aria-hidden="true" />
      {t(`stock.${status}`)}
    </span>
  );
}
