import type { ReactNode } from "react";
import { useNavigate } from "react-router";

import { useI18n } from "../../i18n";
import { Icon } from "../ui/Icon";
import styles from "./PageHeader.module.css";

/** Large title header. `back` renders an in-page back button (browser fallback for Telegram's). */
export function PageHeader({ title, subtitle, back, action }: { title: string; subtitle?: ReactNode; back?: boolean; action?: ReactNode }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <header className={styles.header}>
      {back && (
        <button type="button" className={styles.back} onClick={() => navigate(-1)} aria-label={t("common.back")}>
          <Icon name="chevronLeft" size={20} strokeWidth={2} />
        </button>
      )}
      <div className={styles.titles}>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
