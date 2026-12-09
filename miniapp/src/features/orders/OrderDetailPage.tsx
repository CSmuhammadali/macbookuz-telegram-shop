import { useParams } from "react-router";

import { PageHeader } from "../../components/layout/PageHeader";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { Card, Row } from "../../components/ui/Section";
import { Skeleton } from "../../components/ui/Skeleton";
import { SmartImage } from "../../components/ui/SmartImage";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useMoney } from "../../hooks/useMoney";
import { useTelegramBack } from "../../hooks/useTelegramBack";
import { useI18n } from "../../i18n";
import { formatDate, formatPhone } from "../../lib/format";
import { ApiError } from "../../services/api";
import { useCancelOrder, useOrder, useStore } from "../../services/queries";
import { telegram } from "../../services/telegram";
import type { OrderDetail, OrderStatus } from "../../types/api";
import { StatusBadge } from "./StatusBadge";
import styles from "./Orders.module.css";

const FLOW: OrderStatus[] = ["NEW", "CONFIRMED", "PROCESSING", "READY", "COMPLETED"];

export function OrderDetailPage() {
  const { number = "" } = useParams();
  const { t } = useI18n();
  const showBack = useTelegramBack("/orders");
  const order = useOrder(number);

  if (order.isPending) {
    return (
      <div style={{ padding: 16, display: "grid", gap: 12 }}>
        <Skeleton height={30} width="60%" />
        <Skeleton height={180} radius="var(--r-lg)" />
        <Skeleton height={140} radius="var(--r-lg)" />
      </div>
    );
  }
  if (order.isError) {
    if (order.error instanceof ApiError && order.error.status === 404) {
      return <EmptyState icon="receipt" title={t("error.notFound")} text={t("error.notFoundText")} />;
    }
    return <ErrorState error={order.error} onRetry={() => order.refetch()} />;
  }
  return <OrderView order={order.data} showBack={showBack} />;
}

function OrderView({ order, showBack }: { order: OrderDetail; showBack: boolean }) {
  const { t, lang } = useI18n();
  const money = useMoney();
  const toast = useToast();
  const cancel = useCancelOrder();
  const { data: store } = useStore();

  const reached = new Map(order.events.map((e) => [e.to_status, e.created_at]));
  const currentIndex = FLOW.indexOf(order.status);

  const onCancel = async () => {
    if (!(await telegram.confirm(t("orders.cancelConfirm")))) return;
    cancel.mutate(
      { number: order.number },
      {
        onSuccess: () => toast.show(t("orders.cancelled")),
        onError: (error) => toast.show(error instanceof ApiError ? error.message : t("error.generic"), { tone: "error" }),
      },
    );
  };

  return (
    <div className={styles.detail}>
      <PageHeader
        back={showBack}
        title={order.number}
        subtitle={formatDate(order.created_at, lang, true)}
      />

      <div className={styles.detailBody}>
        <Card>
          <div className={styles.statusHead}>
            <StatusBadge status={order.status} />
          </div>
          <p className={styles.statusHint}>{t(`status.hint.${order.status}`)}</p>
          {order.status === "CANCELLED" ? (
            order.cancel_reason && (
              <p className={styles.cancelReason}>
                {t("orders.cancelReason")}: {order.cancel_reason}
              </p>
            )
          ) : (
            <ol className={styles.timeline}>
              {FLOW.map((status, i) => {
                const done = i <= currentIndex;
                const at = reached.get(status);
                return (
                  <li key={status} className={`${styles.step} ${done ? styles.stepDone : ""} ${i === currentIndex ? styles.stepCurrent : ""}`}>
                    <span className={styles.stepDot}>{done && <Icon name="check" size={12} strokeWidth={3} />}</span>
                    <span className={styles.stepLabel}>{t(`status.${status}`)}</span>
                    {at && done && <span className={styles.stepTime}>{formatDate(at, lang, true)}</span>}
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <h2 className={styles.blockTitle}>{t("orders.products")}</h2>
        <Card>
          <ul className={styles.items}>
            {order.items.map((item) => (
              <li key={item.id} className={styles.item}>
                <SmartImage src={item.image ?? undefined} alt="" className={styles.itemImage} />
                <div className={styles.itemInfo}>
                  <p className={styles.itemName}>{item.product_name}</p>
                  {item.variant_label && <p className={styles.itemMeta}>{item.variant_label}</p>}
                  <p className={styles.itemMeta}>
                    {item.condition && t(`condition.${item.condition}`)}
                    {item.warranty_months > 0 && ` · ${t("product.warranty")}: ${t("common.months", { n: item.warranty_months })}`}
                  </p>
                  <div className={styles.itemPrice}>
                    <span>
                      {item.quantity} × {money(item.unit_price)}
                    </span>
                    <strong className="tabular">{money(item.line_total)}</strong>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Row label={t("cart.subtotal")} value={money(order.subtotal)} />
          <Row
            label={t("cart.delivery")}
            value={
              order.delivery_fee === null ? t("cart.deliveryAgreed") : order.delivery_fee === 0 ? t("cart.deliveryFree") : money(order.delivery_fee)
            }
          />
          <Row strong label={t("cart.total")} value={money(order.total)} />
        </Card>

        <h2 className={styles.blockTitle}>{t("orders.delivery")}</h2>
        <Card>
          <Row
            label={t("checkout.method")}
            value={order.delivery_method === "DELIVERY" ? t("checkout.delivery") : t("checkout.pickup")}
          />
          {order.delivery_method === "DELIVERY" && order.address && <Row label={t("checkout.address")} value={order.address} />}
          {order.delivery_method === "PICKUP" && store?.address && <Row label={t("checkout.pickupAddress")} value={store.address} />}
          <Row label={t("checkout.name")} value={order.customer_name} />
          <Row label={t("checkout.phone")} value={formatPhone(order.phone)} />
          {order.customer_note && <Row label={t("orders.note")} value={order.customer_note} />}
          <Row label={t("orders.payment")} value={t("orders.paymentText")} />
        </Card>

        <div className={styles.detailActions}>
          {store?.support_username && (
            <Button
              variant="outline"
              block
              icon="chat"
              onClick={() => telegram.openTelegramLink(`https://t.me/${store.support_username}`)}
            >
              {t("orders.help")}
            </Button>
          )}
          {order.can_cancel && (
            <Button variant="danger" block loading={cancel.isPending} onClick={onCancel}>
              {t("orders.cancel")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
