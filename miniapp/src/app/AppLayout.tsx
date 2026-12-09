import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";

import { TabBar } from "../components/layout/TabBar";
import styles from "./AppLayout.module.css";

const TAB_ROUTES = ["/", "/catalog", "/cart", "/orders", "/profile"];

export function AppLayout() {
  const { pathname } = useLocation();
  const withTabs = TAB_ROUTES.includes(pathname);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return (
    <div className={`${styles.shell} ${withTabs ? styles.withTabs : ""}`}>
      <main key={pathname} className={styles.page}>
        <Outlet />
      </main>
      {withTabs && <TabBar />}
    </div>
  );
}
