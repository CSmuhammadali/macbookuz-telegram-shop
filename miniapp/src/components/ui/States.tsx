import type { ReactNode } from "react";

import { useI18n } from "../../i18n";
import { ApiError } from "../../services/api";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import styles from "./States.module.css";

export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className={styles.state}>
      <div className={styles.art}>
        <span className={styles.ring} />
        <Icon name={icon} size={30} strokeWidth={1.5} />
      </div>
      <h2 className={styles.title}>{title}</h2>
      {text && <p className={styles.text}>{text}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  let text = t("error.generic");
  if (error instanceof ApiError) {
    if (error.code === "network") text = t("error.network");
    else if (error.status === 401) text = t("error.auth");
    else if (error.message && error.message !== "error") text = error.message;
  }
  return (
    <EmptyState
      icon="alert"
      title={t("error.title")}
      text={text}
      action={onRetry && <Button variant="secondary" onClick={onRetry}>{t("common.retry")}</Button>}
    />
  );
}

export function PageLoader() {
  return (
    <div className={styles.loader} aria-busy="true">
      <span className={styles.spinner} />
    </div>
  );
}
