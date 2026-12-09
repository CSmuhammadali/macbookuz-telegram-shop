import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";

import { Gallery } from "../../components/product/Gallery";
import { ProductRail } from "../../components/product/ProductCollections";
import { VariantSelector } from "../../components/product/VariantSelector";
import { Badge, StockIndicator } from "../../components/ui/Badge";
import { Button, IconButton } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { Price } from "../../components/ui/Price";
import { SectionHeader } from "../../components/ui/Section";
import { Skeleton } from "../../components/ui/Skeleton";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useMainButton } from "../../hooks/useMainButton";
import { useMoney } from "../../hooks/useMoney";
import { useTelegramBack } from "../../hooks/useTelegramBack";
import { useI18n } from "../../i18n";
import { ApiError } from "../../services/api";
import { useAddToCart, useCart, useProduct, useStore } from "../../services/queries";
import type { ProductDetail, Variant } from "../../types/api";
import styles from "./ProductPage.module.css";

export function ProductPage() {
  const { slug = "" } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const product = useProduct(slug);
  const showBack = useTelegramBack("/catalog");

  if (product.isPending) return <ProductSkeleton />;
  if (product.isError) {
    if (product.error instanceof ApiError && product.error.status === 404) {
      return (
        <EmptyState
          icon="search"
          title={t("error.notFound")}
          text={t("error.notFoundText")}
          action={<Button onClick={() => navigate("/catalog")}>{t("cart.toCatalog")}</Button>}
        />
      );
    }
    return <ErrorState error={product.error} onRetry={() => product.refetch()} />;
  }
  return <ProductView key={product.data.id} product={product.data} showBack={showBack} />;
}

function ProductView({ product, showBack }: { product: ProductDetail; showBack: boolean }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const toast = useToast();
  const money = useMoney();
  const { data: store } = useStore();
  const { data: cart } = useCart();
  const add = useAddToCart();

  const initial = product.variants.find((v) => v.id === product.default_variant_id) ?? product.variants[0];
  const [variant, setVariant] = useState<Variant | undefined>(initial);

  // Show images for the chosen colour (plus colour-neutral ones) when such images exist.
  const images = useMemo(() => {
    const colorIds = new Set(product.attributes.filter((a) => a.kind === "COLOR").flatMap((a) => a.values.map((v) => v.id)));
    const chosen = variant?.value_ids.find((id) => colorIds.has(id));
    const matching = product.images.filter((image) => image.color_value_id === chosen);
    if (!chosen || matching.length === 0) return product.images;
    return [...matching, ...product.images.filter((image) => image.color_value_id === null)];
  }, [product, variant]);

  const inCart = cart?.items.find((line) => line.variant.id === variant?.id)?.quantity ?? 0;
  const out = !variant || variant.stock_status === "out_of_stock";
  const maxed = !!variant && inCart >= variant.max_quantity;
  const canAdd = !out && !maxed && !add.isPending;

  const addToCart = () => {
    if (!variant || !canAdd) return;
    add.mutate(
      { variantId: variant.id },
      {
        onSuccess: () =>
          toast.show(t("product.added"), { action: { label: t("product.goToCart"), onClick: () => navigate("/cart") } }),
        onError: (error) => toast.show(error instanceof ApiError ? error.message : t("error.generic"), { tone: "error" }),
      },
    );
  };

  const buttonText = out
    ? t("product.outOfStock")
    : maxed
      ? t("product.maxReached")
      : `${t("product.addToCart")} · ${money(variant!.price)}`;
  const fallback = useMainButton({ text: buttonText, onClick: addToCart, enabled: canAdd, loading: add.isPending });

  useEffect(() => {
    document.title = product.name;
    return () => {
      document.title = "MACBOOKUZ";
    };
  }, [product.name]);

  return (
    <div className={styles.page}>
      <div className={styles.media}>
        {showBack && (
          <IconButton icon="chevronLeft" label={t("common.back")} className={styles.back} onClick={() => navigate(-1)} />
        )}
        <Gallery images={images} alt={product.name} />
      </div>

      <div className={styles.content}>
        <div className={styles.badges}>
          <span className={styles.category}>{product.category.name}</span>
          {product.is_new && <Badge tone="dark" size="sm">{t("badge.new")}</Badge>}
          {product.is_hit && <Badge tone="outline" size="sm">{t("badge.hit")}</Badge>}
        </div>
        <h1 className={styles.name}>{product.name}</h1>
        {product.subtitle && <p className={styles.subtitle}>{product.subtitle}</p>}

        {variant && (
          <div className={styles.priceBlock}>
            <div className={styles.priceRow}>
              <Price value={variant.price} compareAt={variant.compare_at_price} size="xl" />
              {variant.discount_percent > 0 && <Badge tone="brand">−{variant.discount_percent}%</Badge>}
            </div>
            <div className={styles.meta}>
              <StockIndicator status={variant.stock_status} />
              <span className={styles.sku}>
                {t("product.sku")}: {variant.sku}
              </span>
            </div>
          </div>
        )}

        {product.is_demo && (
          <div className={styles.demo} role="note">
            <Icon name="info" size={18} />
            {t("product.demo")}
          </div>
        )}

        {variant && product.variants.length > 1 && (
          <section className={styles.section}>
            <VariantSelector variants={product.variants} attributes={product.attributes} selected={variant} onSelect={setVariant} />
          </section>
        )}

        {variant && (
          <section className={styles.infoCards}>
            <div className={styles.infoCard}>
              <Icon name="shield" size={20} />
              <div>
                <p className={styles.infoTitle}>{t("product.warrantyTitle")}</p>
                <p className={styles.infoText}>
                  {variant.warranty_months > 0
                    ? t("product.warrantyMonths", { n: variant.warranty_months })
                    : t("product.warrantyNone")}
                  {store?.warranty_info ? ` ${store.warranty_info}` : ""}
                </p>
              </div>
            </div>
            <div className={styles.infoCard}>
              <Icon name="truck" size={20} />
              <div>
                <p className={styles.infoTitle}>{t("product.deliveryTitle")}</p>
                <p className={styles.infoText}>{store?.delivery_info || t("product.deliveryDefault")}</p>
              </div>
            </div>
          </section>
        )}

        {product.description && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{t("product.description")}</h2>
            <p className={styles.description}>{product.description}</p>
          </section>
        )}

        {product.specs.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{t("product.specs")}</h2>
            <div className={styles.specs}>
              {product.specs.map((group) => (
                <div key={group.title} className={styles.specGroup}>
                  {group.title && <h3 className={styles.specTitle}>{group.title}</h3>}
                  <dl>
                    {group.items.map((item) => (
                      <div key={item.label} className={styles.specRow}>
                        <dt>{item.label}</dt>
                        <dd>{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {product.related.length > 0 && (
        <section className={styles.related}>
          <SectionHeader title={t("product.related")} />
          <ProductRail products={product.related} />
        </section>
      )}

      {fallback && (
        <div className={styles.buyBar}>
          {inCart > 0 && (
            <Button variant="secondary" size="lg" icon="bag" onClick={() => navigate("/cart")}>
              {inCart}
            </Button>
          )}
          <Button size="lg" block disabled={!canAdd} loading={add.isPending} onClick={addToCart}>
            {inCart > 0 && canAdd ? t("product.addToCart") : buttonText}
          </Button>
        </div>
      )}
      {!fallback && inCart > 0 && (
        <button type="button" className={styles.inCartPill} onClick={() => navigate("/cart")}>
          <Icon name="bag" size={16} /> {t("product.inCart", { n: inCart })}
        </button>
      )}
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div>
      <Skeleton style={{ aspectRatio: "1", width: "100%" }} radius={0} />
      <div style={{ padding: 16, display: "grid", gap: 12 }}>
        <Skeleton width="40%" height={14} />
        <Skeleton width="80%" height={26} />
        <Skeleton width="50%" height={30} />
        <Skeleton height={44} />
        <Skeleton height={44} />
      </div>
    </div>
  );
}
