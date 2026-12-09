/**
 * Thin, defensive wrapper around Telegram.WebApp.
 * Every call degrades gracefully when the app runs in a normal browser
 * (local development) or in an older Telegram client.
 */

type Haptic = "light" | "medium" | "heavy" | "rigid" | "soft";
type Notify = "success" | "warning" | "error";

interface TgButton {
  text: string;
  isVisible: boolean;
  setParams(params: Record<string, unknown>): void;
  show(): void;
  hide(): void;
  enable(): void;
  disable(): void;
  showProgress(leaveActive?: boolean): void;
  hideProgress(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; last_name?: string; username?: string; photo_url?: string; language_code?: string }; start_param?: string };
  version: string;
  platform: string;
  colorScheme: "light" | "dark";
  themeParams: Record<string, string>;
  isExpanded: boolean;
  viewportStableHeight: number;
  ready(): void;
  expand(): void;
  isVersionAtLeast(version: string): boolean;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor?(color: string): void;
  disableVerticalSwipes?(): void;
  enableClosingConfirmation?(): void;
  disableClosingConfirmation?(): void;
  onEvent(event: string, cb: (...args: unknown[]) => void): void;
  offEvent(event: string, cb: (...args: unknown[]) => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  MainButton: TgButton;
  HapticFeedback?: {
    impactOccurred(style: Haptic): void;
    notificationOccurred(type: Notify): void;
    selectionChanged(): void;
  };
  requestContact?(cb: (ok: boolean, response?: { responseUnsafe?: { contact?: { phone_number?: string } } }) => void): void;
  requestWriteAccess?(cb?: (granted: boolean) => void): void;
  openTelegramLink(url: string): void;
  openLink(url: string): void;
  showConfirm?(message: string, cb: (ok: boolean) => void): void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

function webApp(): TgWebApp | null {
  const app = window.Telegram?.WebApp;
  // The SDK script defines WebApp even in a plain browser; initData is only set inside Telegram.
  return app && app.initData ? app : null;
}

function supports(version: string): boolean {
  const app = webApp();
  return !!app && app.isVersionAtLeast(version);
}

export const telegram = {
  get available(): boolean {
    return webApp() !== null;
  },

  get initData(): string {
    return webApp()?.initData ?? "";
  },

  get user() {
    return webApp()?.initDataUnsafe.user ?? null;
  },

  get colorScheme(): "light" | "dark" {
    return webApp()?.colorScheme ?? "light";
  },

  get platform(): string {
    return webApp()?.platform ?? "web";
  },

  init(onThemeChange: (scheme: "light" | "dark") => void): void {
    const app = webApp();
    if (!app) return;
    app.ready();
    app.expand();
    if (supports("7.7")) app.disableVerticalSwipes?.();
    const applyTheme = () => {
      const scheme = app.colorScheme;
      onThemeChange(scheme);
      const bg = scheme === "dark" ? "#0f0f10" : "#f7f6f4";
      if (supports("6.1")) {
        app.setHeaderColor(bg);
        app.setBackgroundColor(bg);
      }
      if (supports("7.10")) app.setBottomBarColor?.(scheme === "dark" ? "#18181a" : "#ffffff");
    };
    applyTheme();
    app.onEvent("themeChanged", applyTheme);
  },

  backButton(show: boolean, onClick: () => void): () => void {
    const app = webApp();
    if (!app || !supports("6.1")) return () => {};
    if (!show) {
      app.BackButton.hide();
      return () => {};
    }
    app.BackButton.show();
    app.BackButton.onClick(onClick);
    return () => {
      app.BackButton.offClick(onClick);
      app.BackButton.hide();
    };
  },

  mainButton(): TgButton | null {
    const app = webApp();
    return app ? app.MainButton : null;
  },

  haptic: {
    impact(style: Haptic = "light") {
      if (supports("6.1")) webApp()?.HapticFeedback?.impactOccurred(style);
    },
    notify(type: Notify) {
      if (supports("6.1")) webApp()?.HapticFeedback?.notificationOccurred(type);
    },
    select() {
      if (supports("6.1")) webApp()?.HapticFeedback?.selectionChanged();
    },
  },

  /** Ask Telegram for the user's phone. Resolves null if unsupported or declined. */
  requestPhone(): Promise<string | null> {
    const app = webApp();
    if (!app?.requestContact || !supports("6.9")) return Promise.resolve(null);
    return new Promise((resolve) => {
      app.requestContact!((ok, response) => {
        resolve(ok ? response?.responseUnsafe?.contact?.phone_number ?? null : null);
      });
    });
  },

  get canRequestPhone(): boolean {
    return supports("6.9") && !!webApp()?.requestContact;
  },

  /** Lets the bot message the user (order status updates). Silently ignored when unsupported. */
  requestWriteAccess(): void {
    const app = webApp();
    if (app?.requestWriteAccess && supports("6.9")) app.requestWriteAccess();
  },

  openTelegramLink(url: string): void {
    const app = webApp();
    if (app) app.openTelegramLink(url);
    else window.open(url, "_blank", "noopener");
  },

  openLink(url: string): void {
    const app = webApp();
    if (app) app.openLink(url);
    else window.open(url, "_blank", "noopener");
  },

  confirm(message: string): Promise<boolean> {
    const app = webApp();
    if (app?.showConfirm && supports("6.2")) {
      return new Promise((resolve) => app.showConfirm!(message, resolve));
    }
    return Promise.resolve(window.confirm(message));
  },
};
