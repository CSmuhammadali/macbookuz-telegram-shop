import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createQueryClient, Providers } from "../app/Providers";
import { routes } from "../app/router";
import type { Cart, ProductDetail, StoreInfo } from "../types/api";

const store: StoreInfo = {
  store_name: "MACBOOKUZ", tagline: "", phone: "", phone_secondary: "", support_username: "", email: "", instagram_url: "",
  address: "", map_url: "", working_hours: "", delivery_enabled: true, pickup_enabled: true, delivery_fee: null,
  delivery_info: "", pickup_info: "", warranty_info: "", currency_code: "UZS", currency_label: "so'm", max_quantity_per_item: 10,
};

const product: ProductDetail = {
  id: 1, slug: "mbp", name: "MacBook Pro 14", subtitle: "", category: { id: 1, slug: "mac", name: "Mac" }, image: null,
  price: 100, compare_at_price: null, discount_percent: 0, stock_status: "in_stock", config: "", variants_count: 2,
  conditions: ["NEW"], is_new: false, is_hit: false, is_featured: false, is_demo: false, description: "", specs: [], images: [],
  attributes: [{ id: 1, code: "chip", name: "Chip", kind: "TEXT", sort_order: 1, values: [
    { id: 10, value: "M4", color_hex: "", sort_order: 0 }, { id: 11, value: "M4 Pro", color_hex: "", sort_order: 1 }] }],
  variants: [
    { id: 101, sku: "A", label: "M4", price: 100, compare_at_price: null, discount_percent: 0, condition: "NEW", warranty_months: 12, value_ids: [10], stock_status: "in_stock", max_quantity: 5, is_default: true },
    { id: 102, sku: "B", label: "M4 Pro", price: 200, compare_at_price: null, discount_percent: 0, condition: "NEW", warranty_months: 12, value_ids: [11], stock_status: "in_stock", max_quantity: 5, is_default: false },
  ],
  default_variant_id: 101, related: [],
};

const emptyCart: Cart = { items: [], count: 0, subtotal: 0, has_problems: false };

function json(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Providers language="uz" client={createQueryClient()}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}

describe("customer journeys", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith("/store/")) return json(store);
      if (url.endsWith("/cart/")) return json(emptyCart);
      if (url.endsWith("/products/mbp/")) return json(product);
      if (url.endsWith("/cart/items/") && init?.method === "POST") {
        const { variant_id } = JSON.parse(String(init.body));
        const variant = product.variants.find((v) => v.id === variant_id)!;
        return json({
          ...emptyCart, count: 1, subtotal: variant.price,
          items: [{ id: 1, quantity: 1, line_total: variant.price, problem: null, available: 5, max_quantity: 5,
            product: { id: 1, slug: "mbp", name: product.name, image: null },
            variant: { id: variant.id, sku: variant.sku, label: variant.label, price: variant.price, compare_at_price: null, condition: "NEW", warranty_months: 12, stock_status: "in_stock" } }],
        } satisfies Cart);
      }
      if (url.includes("/orders/?")) return json({ error: { code: "not_authenticated", message: "Avtorizatsiya talab qilinadi." } }, 401);
      return json({ error: { code: "not_found", message: "Topilmadi." } }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("selects a configuration and adds exactly that variant to the cart", async () => {
    const user = userEvent.setup();
    renderAt("/product/mbp");

    await user.click(await screen.findByRole("button", { name: "M4 Pro" }));
    const add = await screen.findByRole("button", { name: /Savatga qo‘shish · 200/ });
    await user.click(add);

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith("/cart/items/") && init?.method === "POST");
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post![1].body))).toEqual({ variant_id: 102, quantity: 1 });
    });
    expect(await screen.findByText("Savatga qo‘shildi")).toBeInTheDocument();
  });

  it("shows a friendly not-found screen for unknown products", async () => {
    renderAt("/product/missing");
    expect(await screen.findByText("Sahifa topilmadi")).toBeInTheDocument();
  });

  it("shows an empty cart with a path back to the catalog", async () => {
    renderAt("/cart");
    expect(await screen.findByRole("button", { name: "Katalogga o‘tish" })).toBeInTheDocument();
  });

  it("asks to open the store via Telegram when the API refuses auth", async () => {
    renderAt("/orders");
    expect(await screen.findByText("Do‘konni Telegram orqali oching.")).toBeInTheDocument();
  });
});
