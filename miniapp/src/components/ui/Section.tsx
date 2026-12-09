import type { ReactNode } from "react";
import { Link } from "react-router";

import { Icon } from "./Icon";
import styles from "./Section.module.css";

export function SectionHeader({ title, subtitle, to, linkLabel }: { title: string; subtitle?: string; to?: string; linkLabel?: string }) {
  return (
    <div className={styles.header}>
      <div>
        <h2 className={styles.title}>{title}</h2>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className={styles.link}>
          {linkLabel}
          <Icon name="chevronRight" size={16} strokeWidth={2} />
        </Link>
      )}
    </div>
  );
}

export function Card({ children, className, padded = true }: { children: ReactNode; className?: string; padded?: boolean }) {
  return <div className={`${styles.card} ${padded ? styles.padded : ""} ${className ?? ""}`}>{children}</div>;
}

export function Row({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`${styles.row} ${strong ? styles.strong : ""}`}>
      <span className={styles.rowLabel}>{label}</span>
      <span className={styles.rowValue}>{value}</span>
    </div>
  );
}
