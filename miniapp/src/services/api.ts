import type {
  Cart, CheckoutPayload, Facets, HomeData, OrderDetail, OrderSummary, Paginated, ProductCard, ProductDetail,
  Profile, StoreInfo, Category,
} from "../types/api";
import { getLanguage } from "../i18n";
import { telegram } from "./telegram";

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api/v1";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

function authHeader(): string | null {
  if (telegram.initData) return `tma ${telegram.initData}`;
  // Local browser development only; the backend refuses this unless DEBUG + ALLOW_DEV_AUTH.
  if (import.meta.env.DEV) return "dev";
  return null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Accept-Language", getLanguage());
  const auth = authHeader();
  if (auth) headers.set("Authorization", auth);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "network", "network");
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    throw new ApiError(response.status, error?.code ?? "error", error?.message ?? "error", error?.details);
  }
  return body as T;
}

const json = (data: unknown) => JSON.stringify(data);

export type ProductQuery = Record<string, string | number | boolean | undefined>;

function toQuery(params: ProductQuery): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "" && value !== false) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const api = {
  store: () => request<StoreInfo>("/store/"),
  home: () => request<HomeData>("/home/"),
  categories: () => request<Category[]>("/categories/"),
  products: (params: ProductQuery) => request<Paginated<ProductCard>>(`/products/${toQuery(params)}`),
  facets: (category?: string) => request<Facets>(`/products/facets/${toQuery({ category })}`),
  product: (slug: string) => request<ProductDetail>(`/products/${encodeURIComponent(slug)}/`),
  me: () => request<Profile>("/me/"),
  updateMe: (data: Partial<Pick<Profile, "full_name" | "phone" | "default_address">>) =>
    request<Profile>("/me/", { method: "PATCH", body: json(data) }),
  cart: () => request<Cart>("/cart/"),
  addToCart: (variant_id: number, quantity = 1) =>
    request<Cart>("/cart/items/", { method: "POST", body: json({ variant_id, quantity }) }),
  updateCartItem: (id: number, quantity: number) =>
    request<Cart>(`/cart/items/${id}/`, { method: "PATCH", body: json({ quantity }) }),
  removeCartItem: (id: number) => request<Cart>(`/cart/items/${id}/`, { method: "DELETE" }),
  orders: (page = 1) => request<Paginated<OrderSummary>>(`/orders/?page=${page}`),
  order: (number: string) => request<OrderDetail>(`/orders/${encodeURIComponent(number)}/`),
  createOrder: (payload: CheckoutPayload) => request<OrderDetail>("/orders/", { method: "POST", body: json(payload) }),
  cancelOrder: (number: string, reason = "") =>
    request<OrderDetail>(`/orders/${encodeURIComponent(number)}/cancel/`, { method: "POST", body: json({ reason }) }),
};
