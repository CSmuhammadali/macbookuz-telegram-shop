import { useNavigate, useParams } from "react-router";

import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { useMainButton } from "../../hooks/useMainButton";
import { useMoney } from "../../hooks/useMoney";
import { useI18n } from "../../i18n";
import { useOrder } from "../../services/queries";
import styles from "./Orders.module.css";

export function OrderSuccessPage() {
  const { number = "" } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const money = useMoney();
  const order = useOrder(number);
  const fallback = useMainButton({ text: t("success.view"), onClick: () => navigate(`/orders/${number}`, { replace: true }) });

  return (
    <div className={styles.success}>
      <div className={styles.successMark}>
        <span className={styles.successRing} />
        <Icon name="check" size={40} strokeWidth={2.4} />
      </div>
      <h1 className={styles.successTitle}>{t("success.title")}</h1>
      <p className={styles.successText}>{t("success.text")}</p>

      <div className={styles.successCard}>
        <div>
          <span className={styles.successLabel}>{t("success.number")}</span>
          <strong className={`${styles.successValue} tabular`}>{number}</strong>
        </div>
        {order.data && (
          <div>
            <span className={styles.successLabel}>{t("success.total")}</span>
            <strong className={`${styles.successValue} tabular`}>{money(order.data.total)}</strong>
          </div>
        )}
      </div>
      <p className={styles.successNotify}>
        <Icon name="send" size={16} /> {t("success.notify")}
      </p>

      <div className={styles.successActions}>
        {fallback && (
          <Button size="lg" block onClick={() => navigate(`/orders/${number}`, { replace: true })}>
            {t("success.view")}
          </Button>
        )}
        <Button size="lg" block variant="secondary" onClick={() => navigate("/", { replace: true })}>
          {t("success.home")}
        </Button>
      </div>
    </div>
  );
}
