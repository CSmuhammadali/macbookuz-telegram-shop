import { createBrowserRouter } from "react-router";

import { CartPage } from "../features/cart/CartPage";
import { CatalogPage } from "../features/catalog/CatalogPage";
import { CheckoutPage } from "../features/checkout/CheckoutPage";
import { HomePage } from "../features/home/HomePage";
import { NotFoundPage } from "../features/NotFoundPage";
import { OrderDetailPage } from "../features/orders/OrderDetailPage";
import { OrdersPage } from "../features/orders/OrdersPage";
import { OrderSuccessPage } from "../features/orders/OrderSuccessPage";
import { ProductPage } from "../features/product/ProductPage";
import { ProfilePage } from "../features/profile/ProfilePage";
import { AppLayout } from "./AppLayout";
import { RouteError } from "./RouteError";

export const routes = [
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "catalog", element: <CatalogPage /> },
      { path: "product/:slug", element: <ProductPage /> },
      { path: "cart", element: <CartPage /> },
      { path: "checkout", element: <CheckoutPage /> },
      { path: "order-success/:number", element: <OrderSuccessPage /> },
      { path: "orders", element: <OrdersPage /> },
      { path: "orders/:number", element: <OrderDetailPage /> },
      { path: "profile", element: <ProfilePage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}
