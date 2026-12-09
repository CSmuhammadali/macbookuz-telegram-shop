import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";

import { ApiError } from "../lib/api";
import { STATUS_LABELS, STATUS_TONES } from "../lib/labels";
import type { OrderStatus } from "../lib/types";
import { Icon, type IconName } from "./Icon";

/* ---------------------------------------------------------------- button */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  icon?: IconName;
  loading?: boolean;
};

export function Button({ variant = "secondary", size = "md", icon, loading, children, className, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={["btn", `btn-${variant}`, size === "sm" && "btn-sm", !children && "btn-icon", className].filter(Boolean).join(" ")}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon && <Icon name={icon} size={size === "sm" ? 16 : 18} />}
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- fields */
interface FieldProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  className?: string;
  children: (id: string) => ReactNode;
}

export function Field({ label, error, hint, className, children }: FieldProps) {
  const id = useId();
  return (
    <div className={["field", error && "invalid", className].filter(Boolean).join(" ")}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {error ? <span className="field-error" role="alert">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}

type Common = { label: ReactNode; error?: string; hint?: ReactNode; className?: string };

export function TextInput({ label, error, hint, className, ...input }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(id) => <input id={id} className="input" aria-invalid={!!error} {...input} />}
    </Field>
  );
}

export function TextArea({ label, error, hint, className, ...input }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(id) => <textarea id={id} className="textarea" aria-invalid={!!error} {...input} />}
    </Field>
  );
}

export function Select({ label, error, hint, className, children, ...input }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(id) => (
        <select id={id} className="select" aria-invalid={!!error} {...input}>
          {children}
        </select>
      )}
    </Field>
  );
}

/** Money field: shows grouped digits, stores a plain integer (UZS). */
export function MoneyInput({ label, value, onChange, error, hint, placeholder, className }: Common & {
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
}) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(id) => (
        <input
          id={id}
          className="input tabular"
          inputMode="numeric"
          placeholder={placeholder}
          aria-invalid={!!error}
          value={value === null ? "" : value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 13);
            onChange(digits ? Number(digits) : null);
          }}
        />
      )}
    </Field>
  );
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return (
    <label className="row between" style={{ minHeight: 40, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.6 : 1 }}>
      <span>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {hint && <span className="field-hint" style={{ display: "block" }}>{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/* ---------------------------------------------------------------- badges */
export function Badge({ tone = "b-neutral", children, plain }: { tone?: string; children: ReactNode; plain?: boolean }) {
  return <span className={`badge ${tone} ${plain ? "plain" : ""}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}

export function StockBadge({ quantity, status }: { quantity: number; status?: string }) {
  const tone = quantity <= 0 ? "b-danger" : status === "low_stock" ? "b-warning" : "b-success";
  return <Badge tone={tone}><span className="tabular">{quantity}</span> dona</Badge>;
}

/* ---------------------------------------------------------------- modal */
export function Modal({ open, onClose, title, children, footer, wide }: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="modal-root" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        <div className="modal-head">
          <h2>{title}</h2>
          <Button variant="ghost" size="sm" icon="x" aria-label="Yopish" onClick={onClose} />
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------------- confirm */
interface ConfirmOptions {
  title: string;
  text?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...options, resolve })), []);
  const close = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        title={state?.title ?? ""}
        footer={
          <>
            <Button onClick={() => close(false)}>Bekor qilish</Button>
            <Button variant={state?.danger ? "danger" : "primary"} onClick={() => close(true)} autoFocus>
              {state?.confirmLabel ?? "Tasdiqlash"}
            </Button>
          </>
        }
      >
        {state?.text && <div className="muted">{state.text}</div>}
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const value = useContext(ConfirmContext);
  if (!value) throw new Error("useConfirm outside ConfirmProvider");
  return value;
}

/* ---------------------------------------------------------------- toast */
interface ToastApi {
  success: (message: string) => void;
  error: (error: unknown) => void;
}
const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; message: string; error: boolean }[]>([]);
  const next = useRef(1);
  const push = useCallback((message: string, error: boolean) => {
    const id = next.current++;
    setItems((list) => [...list.slice(-2), { id, message, error }]);
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), error ? 5000 : 2800);
  }, []);
  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => push(message, false),
      error: (error) => push(error instanceof ApiError ? error.display : "Kutilmagan xatolik yuz berdi.", true),
    }),
    [push],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.error ? "error" : ""}`}>
            <span className="dot" />
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast outside ToastProvider");
  return value;
}

/* ---------------------------------------------------------------- states */
export function Loader() {
  return (
    <div className="loader" aria-busy="true">
      <span />
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message =
    error instanceof ApiError
      ? error.status === 403
        ? "Bu bo‘limga ruxsatingiz yo‘q."
        : error.status === 404
          ? "Topilmadi."
          : error.display
      : "Ma’lumotni yuklab bo‘lmadi.";
  return (
    <div className="card card-pad" style={{ textAlign: "center", padding: 40 }}>
      <p style={{ fontWeight: 650 }}>{message}</p>
      {onRetry && (
        <Button style={{ marginTop: 14 }} onClick={onRetry}>
          Qayta urinish
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ height = 16, width = "100%" }: { height?: number; width?: number | string }) {
  return <span className="skeleton" style={{ height, width }} aria-hidden="true" />;
}

export function Pagination({ page, pages, count, onPage }: { page: number; pages: number; count: number; onPage: (page: number) => void }) {
  if (count === 0) return null;
  return (
    <div className="pagination">
      <span>
        Jami <b className="tabular">{count}</b> ta
      </span>
      <div className="row">
        <Button size="sm" icon="chevronLeft" aria-label="Oldingi" disabled={page <= 1} onClick={() => onPage(page - 1)} />
        <span className="tabular">
          {page} / {pages}
        </span>
        <Button size="sm" icon="chevronRight" aria-label="Keyingi" disabled={page >= pages} onClick={() => onPage(page + 1)} />
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="search">
      <Icon name="search" size={16} />
      <input className="input" type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function PageHead({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {back}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}
