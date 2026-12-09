import { NavLink } from "react-router";

import { useI18n, type MessageKey } from "../../i18n";
import { useCart } from "../../services/queries";
import { telegram } from "../../services/telegram";
import { Icon, type IconName } from "../ui/Icon";
import styles from "./TabBar.module.css";

const TABS: { to: string; icon: IconName; label: MessageKey; end?: boolean }[] = [
  { to: "/", icon: "home", label: "nav.home", end: true },
  { to: "/catalog", icon: "grid", label: "nav.catalog" },
  { to: "/cart", icon: "bag", label: "nav.cart" },
  { to: "/orders", icon: "receipt", label: "nav.orders" },
  { to: "/profile", icon: "user", label: "nav.profile" },
];

export function TabBar() {
  const { t } = useI18n();
  const { data: cart } = useCart();
  const count = cart?.count ?? 0;
  return (
    <nav className={styles.bar} aria-label="Navigation">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) => `${styles.tab} ${isActive ? styles.active : ""}`}
          onClick={() => telegram.haptic.select()}
        >
          <span className={styles.iconWrap}>
            <Icon name={tab.icon} size={23} strokeWidth={1.7} />
            {tab.to === "/cart" && count > 0 && (
              <span key={count} className={styles.badge}>
                {count > 99 ? "99+" : count}
              </span>
            )}
          </span>
          <span className={styles.label}>{t(tab.label)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
