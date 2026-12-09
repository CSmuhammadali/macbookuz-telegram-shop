import type { ReactNode } from "react";
import { createBrowserRouter, Link, useRouteError, type RouteObject } from "react-router";

import { AttributesPage } from "../pages/AttributesPage";
import { AuditPage } from "../pages/AuditPage";
import { BannersPage } from "../pages/BannersPage";
import { CategoriesPage } from "../pages/CategoriesPage";
import { CustomerDetailPage, CustomersPage } from "../pages/CustomersPage";
import { DashboardPage } from "../pages/DashboardPage";
import { OrderDetailPage } from "../pages/OrderDetailPage";
import { OrdersPage } from "../pages/OrdersPage";
import { ProductEditorPage } from "../pages/product/ProductEditorPage";
import { ProductsPage } from "../pages/ProductsPage";
import { SettingsPage } from "../pages/SettingsPage";
import { StaffPage } from "../pages/StaffPage";
import { useAuth } from "./auth";
import { Layout } from "./Layout";

/** UI guard only — every endpoint enforces the same permission on the server. */
function Guard({ perm, children }: { perm: string; children: ReactNode }) {
  const { can } = useAuth();
  if (can(perm)) return children;
  return (
    <div className="page">
      <div className="card card-pad stack" style={{ maxWidth: 480 }}>
        <h1 style={{ fontSize: 20 }}>Ruxsat yo‘q</h1>
        <p className="muted">Bu bo‘lim sizning rolingiz uchun yopiq. Kerak bo‘lsa, super admin bilan bog‘laning.</p>
        <div><Link to="/" className="btn btn-secondary">Bosh sahifaga</Link></div>
      </div>
    </div>
  );
}

function RouteError() {
  const error = useRouteError() as { status?: number } | undefined;
  const notFound = error?.status === 404;
  return (
    <div className="page">
      <div className="card card-pad stack" style={{ maxWidth: 480 }}>
        <h1 style={{ fontSize: 20 }}>{notFound ? "Sahifa topilmadi" : "Kutilmagan xatolik"}</h1>
        <p className="muted">{notFound ? "Havola noto‘g‘ri yoki sahifa o‘chirilgan." : "Sahifani yangilab ko‘ring. Muammo takrorlansa, administratorga xabar bering."}</p>
        <div className="row">
          <Link to="/" className="btn btn-secondary">Bosh sahifaga</Link>
          {!notFound && <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Yangilash</button>}
        </div>
      </div>
    </div>
  );
}

const guarded = (path: string, perm: string, element: ReactNode): RouteObject => ({ path, element: <Guard perm={perm}>{element}</Guard> });

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          guarded("/", "dashboard.view", <DashboardPage />),
          guarded("/orders", "orders.view", <OrdersPage />),
          guarded("/orders/:number", "orders.view", <OrderDetailPage />),
          guarded("/customers", "customers.view", <CustomersPage />),
          guarded("/customers/:id", "customers.view", <CustomerDetailPage />),
          guarded("/products", "catalog.view", <ProductsPage />),
          guarded("/products/:id", "catalog.view", <ProductEditorPage />),
          guarded("/categories", "catalog.view", <CategoriesPage />),
          guarded("/attributes", "catalog.view", <AttributesPage />),
          guarded("/banners", "catalog.view", <BannersPage />),
          guarded("/settings", "settings.view", <SettingsPage />),
          guarded("/staff", "staff.manage", <StaffPage />),
          guarded("/audit", "audit.view", <AuditPage />),
          { path: "*", element: <RouteError /> },
        ],
      },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes, { basename: "/dashboard" });
