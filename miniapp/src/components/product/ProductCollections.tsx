import type { ProductCard as ProductCardData } from "../../types/api";
import { ProductCardSkeleton } from "../ui/Skeleton";
import { ProductCard } from "./ProductCard";
import styles from "./ProductCollections.module.css";

export function ProductRail({ products }: { products: ProductCardData[] }) {
  return (
    <div className={`${styles.rail} no-scrollbar`}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} size="rail" />
      ))}
    </div>
  );
}

export function ProductGrid({ products, loadingMore }: { products: ProductCardData[]; loadingMore?: boolean }) {
  return (
    <div className={styles.grid}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
      {loadingMore && Array.from({ length: 2 }, (_, i) => <ProductCardSkeleton key={`s${i}`} />)}
    </div>
  );
}

export function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={styles.grid}>
      {Array.from({ length: count }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ProductRailSkeleton() {
  return (
    <div className={`${styles.rail} no-scrollbar`}>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} style={{ width: 172, flex: "none" }}>
          <ProductCardSkeleton />
        </div>
      ))}
    </div>
  );
}
