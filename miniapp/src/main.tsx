import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/base.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";

import { Providers } from "./app/Providers";
import { createRouter } from "./app/router";
import { detectLanguage } from "./i18n";
import { telegram } from "./services/telegram";

const applyTheme = (scheme: "light" | "dark") => {
  document.documentElement.dataset.theme = scheme;
};

applyTheme(telegram.colorScheme);
telegram.init(applyTheme);

const language = detectLanguage(telegram.user?.language_code);
document.documentElement.lang = language;

// Deep link from the bot: t.me/<bot>?startapp=product_<slug> or order_<number>.
const start = new URLSearchParams(window.location.search).get("tgWebAppStartParam")
  ?? window.Telegram?.WebApp?.initDataUnsafe?.start_param;
if (start && window.location.pathname === "/") {
  if (start.startsWith("product_")) window.history.replaceState(null, "", `/product/${start.slice(8)}`);
  else if (start.startsWith("order_")) window.history.replaceState(null, "", `/orders/${start.slice(6)}`);
  else if (start === "orders") window.history.replaceState(null, "", "/orders");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers language={language}>
      <RouterProvider router={createRouter()} />
    </Providers>
  </StrictMode>,
);
