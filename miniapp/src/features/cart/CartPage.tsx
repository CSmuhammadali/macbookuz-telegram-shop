import { Link, useNavigate } from "react-router";

import { PageHeader } from "../../components/layout/PageHeader";
import { Button } from "../../components/ui/Button";
import { Stepper } from "../../components/ui/Controls";
import { Icon } from "../../components/ui/Icon";
import { Price } from "../../components/ui/Price";
import { Card, Row } from "../../components/ui/Section";
import { Skeleton } from "../../components/ui/Skeleton";
import { SmartImage } from "../../components/ui/SmartImage";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useMainButton } from "../../hooks/useMainButton";
import { useMoney } from "../../hooks/useMoney";
import { useI18n } from "../../i18n";
import { ApiError } from "../../services/api";
import { useCart, useRemoveCartItem, useStore, useUpdateCartItem } from "../../services/queries";
import type { CartLine } from "../../types/api";
import styles from "./CartPage.module.css";

export function CartPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const cart = useCart();
  const { data: store } = useStore();
  const money = useMoney();

  const hasItems = !!cart.data && cart.data.items.length > 0;
  const canCheckout = hasItems && !cart.data!.has_problems && cart.data!.count > 0;
  const fallback = useMainButton({
    text: t("cart.checkout"),
    onClick: () => navigate("/checkout"),
    visible: hasItems,
    enabled: canCheckout,
  });

  if (cart.isPending) {
    return (
      <>
        <PageHeader title={t("cart.title")} />
        <div className={styles.list}>
          {[0, 1].map((i) => (
            <Skeleton key={i} height={116} radius="var(--r-lg)" />
          ))}
        </div>
      </>
    );
  }
  if (cart.isError) return <ErrorState error={cart.error} onRetry={() => cart.refetch()} />;

  if (!hasItems) {
    return (
      <>
        <PageHeader title={t("cart.title")} />
        <EmptyState
          icon="bag"
          title={t("cart.empty")}
          text={t("cart.emptyText")}
          action={<Button onClick={() => navigate("/catalog")}>{t("cart.toCatalog")}</Button>}
        />
      </>
    );
  }

  const data = cart.data!;
  const fee = store?.delivery_enabled ? store.delivery_fee : 0;

  return (
    <div>
      <PageHeader title={t("cart.title")} subtitle={t("cart.items", { n: data.count })} />
      <div className={styles.list}>
        {data.items.map((line) => (
          <CartItem key={line.id} line={line} />
        ))}
      </div>

      {data.has_problems && (
        <p className={styles.problemNote} role="alert">
          <Icon name="alert" size={18} /> {t("cart.fixProblems")}
        </p>
      )}

      <div className={styles.summary}>
        <Card>
          <Row label={t("cart.subtotal")} value={money(data.subtotal)} />
          <Row
            label={t("cart.delivery")}
            value={fee === null || fee === undefined ? t("cart.deliveryAgreed") : fee === 0 ? t("cart.deliveryFree") : money(fee)}
          />
          <Row strong label={t("cart.total")} value={money(data.subtotal + (fee ?? 0))} />
        </Card>
        <p className={styles.payment}>
          <Icon name="info" size={16} /> {t("cart.paymentNote")}
        </p>
        {fallback && (
          <Button size="lg" block disabled={!canCheckout} onClick={() => navigate("/checkout")} iconRight="arrowRight">
            {t("cart.checkout")}
          </Button>
        )}
        <Link to="/catalog" className={styles.continue}>
          {t("cart.continue")}
        </Link>
      </div>
    </div>
  );
}

function CartItem({ line }: { line: CartLine }) {
  const { t } = useI18n();
  const toast = useToast();
  const update = useUpdateCartItem();
  const remove = useRemoveCartItem();
  const onError = (error: unknown) =>
    toast.show(error instanceof ApiError ? error.message : t("error.generic"), { tone: "error" });

  const problem =
    line.problem === "insufficient_stock"
      ? t("cart.problem.insufficient_stock", { n: line.available })
      : line.problem
        ? t(`cart.problem.${line.problem}`)
        : null;
  const max = Math.max(1, Math.min(line.max_quantity, line.available || line.quantity));

  return (
    <article className={`${styles.item} ${problem ? styles.itemProblem : ""}`}>
      <Link to={`/product/${line.product.slug}`} className={styles.thumb}>
        <SmartImage src={line.product.image?.thumb} alt={line.product.name} className={styles.thumbImage} />
      </Link>
      <div className={styles.info}>
        <div className={styles.head}>
          <Link to={`/product/${line.product.slug}`} className={styles.name}>
            {line.product.name}
          </Link>
          <button
            type="button"
            className={styles.remove}
            aria-label={t("cart.remove")}
            onClick={() => remove.mutate(line.id, { onError })}
          >
            <Icon name="trash" size={18} />
          </button>
        </div>
        {line.variant.label && <p className={styles.variant}>{line.variant.label}</p>}
        {line.variant.condition === "USED" && <p className={styles.variant}>{t("condition.USED")}</p>}
        {problem && <p className={styles.problem}>{problem}</p>}
        <div className={styles.bottom}>
          <Price value={line.variant.price} compareAt={line.variant.compare_at_price} size="sm" />
          {line.problem !== "unavailable" && line.problem !== "out_of_stock" && (
            <Stepper
              label={t("common.pcs")}
              value={line.quantity}
              max={line.problem === "insufficient_stock" ? Math.max(line.quantity, line.available) : max}
              onChange={(quantity) => update.mutate({ id: line.id, quantity }, { onError })}
            />
          )}
        </div>
      </div>
    </article>
  );
}
