import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";

import { Icon, type IconName } from "../components/Icon";
import { Button, useToast } from "../components/ui";
import { api } from "../lib/api";
import { initials } from "../lib/format";
import { ROLE_LABELS } from "../lib/labels";
import { useAuth } from "./auth";
import { PasswordModal } from "./PasswordModal";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  perm: string;
  end?: boolean;
}

const SECTIONS: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { to: "/", label: "Bosh sahifa", icon: "chart", perm: "dashboard.view", end: true },
      { to: "/orders", label: "Buyurtmalar", icon: "receipt", perm: "orders.view" },
      { to: "/customers", label: "Mijozlar", icon: "users", perm: "customers.view" },
    ],
  },
  {
    label: "Katalog",
    items: [
      { to: "/products", label: "Mahsulotlar", icon: "box", perm: "catalog.view" },
      { to: "/categories", label: "Kategoriyalar", icon: "grid", perm: "catalog.view" },
      { to: "/attributes", label: "Xususiyatlar", icon: "tag", perm: "catalog.view" },
      { to: "/banners", label: "Bannerlar", icon: "image", perm: "catalog.view" },
    ],
  },
  {
    label: "Tizim",
    items: [
      { to: "/settings", label: "Sozlamalar", icon: "settings", perm: "settings.view" },
      { to: "/staff", label: "Xodimlar", icon: "key", perm: "staff.manage" },
      { to: "/audit", label: "Audit jurnali", icon: "history", perm: "audit.view" },
    ],
  },
];

export function Layout() {
  const { user, can } = useAuth();
  const client = useQueryClient();
  const toast = useToast();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  // New orders badge; light polling so operators notice incoming orders.
  const counts = useQuery({ queryKey: ["order-counts"], queryFn: api.orderCounts, enabled: can("orders.view"), refetchInterval: 60_000 });

  useEffect(() => setOpen(false), [pathname]);

  const logout = async () => {
    try {
      await api.logout();
    } catch (error) {
      toast.error(error);
    }
    client.clear();
    client.setQueryData(["me"], null);
  };

  const sidebar = (
    <aside className={`sidebar ${open ? "open" : ""}`}>
      <div className="brand">
        <img src="/dashboard/logo-mark.svg" width={34} height={34} alt="" />
        <div>
          <b>MACBOOK<span>UZ</span></b>
          <small>Boshqaruv paneli</small>
        </div>
      </div>
      <nav className="nav" aria-label="Bo‘limlar">
        {SECTIONS.map((section, i) => {
          const items = section.items.filter((item) => can(item.perm));
          if (items.length === 0) return null;
          return (
            <div key={i}>
              {section.label && <div className="nav-label">{section.label}</div>}
              {items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "active" : "")}>
                  <Icon name={item.icon} size={18} />
                  {item.label}
                  {item.to === "/orders" && !!counts.data?.NEW && <span className="count">{counts.data.NEW}</span>}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="me">
        <span className="avatar">{initials(user?.display_name ?? "")}</span>
        <div className="me-info">
          <b>{user?.display_name}</b>
          <span>{user ? ROLE_LABELS[user.role] : ""}</span>
        </div>
        <Button variant="ghost" size="sm" icon="key" title="Parolni o‘zgartirish" aria-label="Parolni o‘zgartirish" onClick={() => setPasswordOpen(true)} />
        <Button variant="ghost" size="sm" icon="logout" title="Chiqish" aria-label="Chiqish" onClick={logout} />
      </div>
    </aside>
  );

  return (
    <div className="shell">
      {sidebar}
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div style={{ minWidth: 0 }}>
        <header className="topbar">
          <Button variant="ghost" size="sm" icon="menu" aria-label="Menyu" onClick={() => setOpen(true)} />
          <b style={{ letterSpacing: "0.04em" }}>
            MACBOOK<span style={{ color: "var(--brand)" }}>UZ</span>
          </b>
        </header>
        <main className="main">
          <Outlet />
        </main>
      </div>
      <PasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
