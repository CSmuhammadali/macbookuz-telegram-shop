import { useMoney } from "../../hooks/useMoney";
import styles from "./Price.module.css";

export function Price({ value, compareAt, size = "md", prefix }: {
  value: number;
  compareAt?: number | null;
  size?: "sm" | "md" | "lg" | "xl";
  prefix?: string;
}) {
  const money = useMoney();
  const discounted = compareAt && compareAt > value;
  return (
    <span className={`${styles.price} ${styles[size]}`}>
      {prefix && <span className={styles.prefix}>{prefix}</span>}
      <span className={`${styles.current} ${discounted ? styles.sale : ""} tabular`}>{money(value)}</span>
      {discounted ? <s className={`${styles.old} tabular`}>{money(compareAt)}</s> : null}
    </span>
  );
}
