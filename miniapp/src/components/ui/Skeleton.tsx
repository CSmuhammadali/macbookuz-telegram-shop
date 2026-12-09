import type { CSSProperties } from "react";

import styles from "./Skeleton.module.css";

export function Skeleton({ width, height, radius, style, className }: {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <span
      className={`${styles.skeleton} ${className ?? ""}`}
      style={{ width, height, borderRadius: radius, ...style }}
      aria-hidden="true"
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <div className={styles.card} aria-hidden="true">
      <Skeleton className={styles.media} />
      <Skeleton height={14} width="85%" />
      <Skeleton height={12} width="60%" />
      <Skeleton height={18} width="50%" style={{ marginTop: 6 }} />
    </div>
  );
}
