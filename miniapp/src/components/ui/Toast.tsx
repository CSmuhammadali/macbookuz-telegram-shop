import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import { telegram } from "../../services/telegram";
import { Icon, type IconName } from "./Icon";
import styles from "./Toast.module.css";

type Tone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
  action?: { label: string; onClick: () => void };
  leaving?: boolean;
}

interface ToastApi {
  show: (message: string, options?: { tone?: Tone; action?: ToastItem["action"]; duration?: number }) => void;
}

const ToastContext = createContext<ToastApi | null>(null);
const ICONS: Record<Tone, IconName> = { success: "check", error: "alert", info: "info" };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
    window.setTimeout(() => setItems((list) => list.filter((item) => item.id !== id)), 220);
  }, []);

  const show = useCallback<ToastApi["show"]>(
    (message, options = {}) => {
      const id = nextId.current++;
      const tone = options.tone ?? "success";
      telegram.haptic.notify(tone === "error" ? "error" : "success");
      setItems((list) => [...list.slice(-1), { id, message, tone, action: options.action }]);
      window.setTimeout(() => dismiss(id), options.duration ?? 2600);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.stack} role="status" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={`${styles.toast} ${styles[item.tone]} ${item.leaving ? styles.leaving : ""}`}>
            <span className={styles.icon}>
              <Icon name={ICONS[item.tone]} size={16} strokeWidth={2.2} />
            </span>
            <span className={styles.message}>{item.message}</span>
            {item.action && (
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  item.action!.onClick();
                  dismiss(item.id);
                }}
              >
                {item.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside ToastProvider");
  return value;
}
