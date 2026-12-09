import type { ButtonHTMLAttributes, ReactNode } from "react";

import { telegram } from "../../services/telegram";
import { Icon, type IconName } from "./Icon";
import styles from "./Button.module.css";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  children?: ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  block,
  loading,
  icon,
  iconRight,
  children,
  className,
  disabled,
  onClick,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[styles.button, styles[variant], styles[size], block && styles.block, loading && styles.loading, className]
        .filter(Boolean)
        .join(" ")}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={(event) => {
        telegram.haptic.impact("light");
        onClick?.(event);
      }}
      {...rest}
    >
      {loading && <span className={styles.spinner} aria-hidden="true" />}
      <span className={styles.content}>
        {icon && <Icon name={icon} size={size === "sm" ? 18 : 20} />}
        {children}
        {iconRight && <Icon name={iconRight} size={size === "sm" ? 18 : 20} />}
      </span>
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: string;
  tone?: "plain" | "surface";
  badge?: number;
}

export function IconButton({ icon, label, tone = "surface", badge, className, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} className={[styles.iconButton, styles[`tone_${tone}`], className].filter(Boolean).join(" ")} {...rest}>
      <Icon name={icon} size={20} />
      {badge ? <span className={styles.dot}>{badge > 9 ? "9+" : badge}</span> : null}
    </button>
  );
}
