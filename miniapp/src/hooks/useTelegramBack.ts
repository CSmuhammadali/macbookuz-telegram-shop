import { useEffect } from "react";
import { useNavigate } from "react-router";

import { telegram } from "../services/telegram";

/**
 * Shows Telegram's native back button while the page is mounted.
 * Returns true when no native button exists, so the page can render its own.
 */
export function useTelegramBack(fallback = "/"): boolean {
  const navigate = useNavigate();
  useEffect(() => {
    const goBack = () => {
      if (window.history.state && window.history.state.idx > 0) navigate(-1);
      else navigate(fallback, { replace: true });
    };
    return telegram.backButton(true, goBack);
  }, [navigate, fallback]);
  return !telegram.available;
}
