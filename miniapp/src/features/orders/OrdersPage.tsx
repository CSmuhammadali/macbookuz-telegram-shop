import { Link, useNavigate } from "react-router";

import { PageHeader } from "../../components/layout/PageHeader";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { Skeleton } from "../../components/ui/Skeleton";
import { SmartImage } from "../../components/ui/SmartImage";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { useMoney } from "../../hooks/useMoney";
import { useI18n } from "../../i18n";
import { formatDate } from "../../lib/format";
import { useOrders } from "../../services/queries";
import { StatusBadge } from "./StatusBadge";
import styles from "./Orders.module.css";

export function OrdersPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const money = useMoney();
  const orders = useOrders();
  const items = orders.data?.pages.flatMap((page) => page.results) ?? [];

  return (
    <div>
      <PageHeader title={t("orders.title")} />
      {orders.isPending ? (
        <div className={styles.list}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={128} radius="var(--r-lg)" />
          ))}
        </div>
      ) : orders.isError ? (
        <ErrorState error={orders.error} onRetry={() => orders.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="receipt"
          title={t("orders.empty")}
          text={t("orders.emptyText")}
          action={<Button onClick={() => navigate("/catalog")}>{t("cart.toCatalog")}</Button>}
        />
      ) : (
        <div className={styles.list}>
          {items.map((order) => (
            <Link key={order.number} to={`/orders/${order.number}`} className={styles.orderCard}>
              <div className={styles.orderHead}>
                <div>
                  <p className={`${styles.orderNumber} tabular`}>{order.number}</p>
                  <p className={styles.orderDate}>{formatDate(order.created_at, lang, true)}</p>
                </div>
                <StatusBadge status={order.status} />
              </div>
              <div className={styles.orderFoot}>
                <div className={styles.previews}>
                  {order.preview_images.slice(0, 3).map((src, i) => (
                    <SmartImage key={i} src={src} alt="" className={styles.preview} />
                  ))}
                  {order.preview_images.length === 0 && <SmartImage alt="" className={styles.preview} />}
                </div>
                <div className={styles.orderTotal}>
                  <span className={styles.orderCount}>{t("orders.items", { n: order.items_count })}</span>
                  <strong className="tabular">{money(order.total)}</strong>
                </div>
                <Icon name="chevronRight" size={18} className={styles.chevron} />
              </div>
            </Link>
          ))}
          {orders.hasNextPage && (
            <Button variant="secondary" block loading={orders.isFetchingNextPage} onClick={() => orders.fetchNextPage()}>
              {t("catalog.loadMore")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
