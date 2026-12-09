import { memo } from "react";
import { Link } from "react-router";

import { useI18n } from "../../i18n";
import type { ProductCard as ProductCardData } from "../../types/api";
import { Badge, StockIndicator } from "../ui/Badge";
import { Price } from "../ui/Price";
import { SmartImage } from "../ui/SmartImage";
import styles from "./ProductCard.module.css";

export const ProductCard = memo(function ProductCard({ product, size = "grid" }: { product: ProductCardData; size?: "grid" | "rail" }) {
  const { t } = useI18n();
  const out = product.stock_status === "out_of_stock";
  const onlyUsed = product.conditions.length === 1 && product.conditions[0] === "USED";
  return (
    <Link to={`/product/${product.slug}`} className={`${styles.card} ${styles[size]} ${out ? styles.out : ""}`}>
      <div className={styles.media}>
        <SmartImage src={product.image?.thumb} alt={product.name} className={styles.image} />
        <div className={styles.badges}>
          {product.discount_percent > 0 && <Badge tone="brand" size="sm">−{product.discount_percent}%</Badge>}
          {product.is_new && <Badge tone="dark" size="sm">{t("badge.new")}</Badge>}
          {product.is_hit && !product.is_new && <Badge tone="outline" size="sm">{t("badge.hit")}</Badge>}
          {onlyUsed && <Badge tone="warning" size="sm">{t("badge.used")}</Badge>}
        </div>
      </div>
      <div className={styles.body}>
        <h3 className={styles.name}>{product.name}</h3>
        {product.config && <p className={styles.config}>{product.config}</p>}
        <div className={styles.footer}>
          <Price
            value={product.price}
            compareAt={product.compare_at_price}
            size={size === "rail" ? "md" : "md"}
            prefix={product.variants_count > 1 ? t("common.from") : undefined}
          />
          <StockIndicator status={product.stock_status} compact />
        </div>
      </div>
    </Link>
  );
});
