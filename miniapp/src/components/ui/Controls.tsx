import type { ReactNode } from "react";

import { telegram } from "../../services/telegram";
import { Icon } from "./Icon";
import styles from "./Controls.module.css";

export function Stepper({ value, min = 1, max, onChange, disabled, label }: {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  label: string;
}) {
  const change = (next: number) => {
    telegram.haptic.select();
    onChange(next);
  };
  return (
    <div className={styles.stepper} role="group" aria-label={label}>
      <button type="button" aria-label="−" disabled={disabled || value <= min} onClick={() => change(value - 1)}>
        <Icon name="minus" size={16} strokeWidth={2.2} />
      </button>
      <output className={`${styles.stepperValue} tabular`} aria-live="polite">
        {value}
      </output>
      <button type="button" aria-label="+" disabled={disabled || value >= max} onClick={() => change(value + 1)}>
        <Icon name="plus" size={16} strokeWidth={2.2} />
      </button>
    </div>
  );
}

export function Chip({ active, onClick, children, count }: { active?: boolean; onClick?: () => void; children: ReactNode; count?: number }) {
  return (
    <button
      type="button"
      className={`${styles.chip} ${active ? styles.chipActive : ""}`}
      aria-pressed={active}
      onClick={() => {
        telegram.haptic.select();
        onClick?.();
      }}
    >
      {children}
      {count ? <span className={styles.chipCount}>{count}</span> : null}
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.segmented} role="radiogroup">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={value === option.value ? styles.segActive : ""}
          onClick={() => {
            telegram.haptic.select();
            onChange(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label className={styles.toggleRow}>
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        className={styles.toggle}
        checked={checked}
        onChange={(event) => {
          telegram.haptic.select();
          onChange(event.target.checked);
        }}
      />
    </label>
  );
}
