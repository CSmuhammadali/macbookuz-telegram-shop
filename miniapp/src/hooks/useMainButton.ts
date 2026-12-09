import { useEffect, useRef } from "react";

import { telegram } from "../services/telegram";

interface Options {
  text: string;
  onClick: () => void;
  visible?: boolean;
  enabled?: boolean;
  loading?: boolean;
}

/**
 * Drives Telegram's MainButton in brand colours. Returns true when the native
 * button is unavailable (browser), so the page renders its own sticky button.
 */
export function useMainButton({ text, onClick, visible = true, enabled = true, loading = false }: Options): boolean {
  const handler = useRef(onClick);
  handler.current = onClick;

  useEffect(() => {
    const button = telegram.mainButton();
    if (!button) return;
    const click = () => handler.current();
    button.onClick(click);
    return () => {
      button.offClick(click);
      button.hideProgress();
      button.hide();
    };
  }, []);

  useEffect(() => {
    const button = telegram.mainButton();
    if (!button) return;
    if (!visible) {
      button.hide();
      return;
    }
    button.setParams({
      text,
      color: enabled ? "#B5120B" : "#C9C6C1",
      text_color: "#FFFFFF",
      is_active: enabled && !loading,
      is_visible: true,
    });
    if (loading) button.showProgress(false);
    else button.hideProgress();
  }, [text, visible, enabled, loading]);

  return !telegram.available;
}
