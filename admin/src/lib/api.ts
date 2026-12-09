import type {
  Attribute, AttributeValue, AuditEntry, Banner, Category, Customer, OrderDetail, OrderListItem, OrderStatus, Overview,
  Paginated, Product, ProductImage, ProductInput, ProductListItem, StaffMe, StaffUser, StockMovement, StoreSettings,
  Variant, VariantInput,
} from "./types";

const BASE = "/api/v1/admin";
const CSRF_COOKIE = "mbz_csrftoken";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }

  /** Field errors from a 400 response, flattened to one message per field. */
  get fieldErrors(): Record<string, string> {
    if (this.code !== "invalid" || !this.details || typeof this.details !== "object" || Array.isArray(this.details)) return {};
    return Object.fromEntries(
      Object.entries(this.details as Record<string, unknown>).map(([key, value]) => [
        key,
        Array.isArray(value) ? String(value[0]) : String(value),
      ]),
    );
  }

  /** Best single message to show in a toast. */
  get display(): string {
    if (this.code === "invalid" && this.details) {
      const details = this.details;
      if (Array.isArray(details)) return String(details[0]);
      const nonField = (details as Record<string, unknown>).non_field_errors;
      if (Array.isArray(nonField)) return String(nonField[0]);
    }
    return this.message;
  }
}

function readCookie(name: string): string | null {
  const match = document.cookie.split("; ").find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1] ?? "") : null;
}

let csrfReady: Promise<void> | null = null;
async function ensureCsrf(): Promise<void> {
  if (readCookie(CSRF_COOKIE)) return;
  csrfReady ??= fetch(`${BASE}/auth/csrf/`, { credentials: "same-origin" }).then(() => undefined);
  await csrfReady;
  csrfReady = null;
}

/** Fired when the server says the session is gone, so the app can return to the login screen. */
export const SESSION_EXPIRED = "mbz:session-expired";

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    await ensureCsrf();
    headers.set("X-CSRFToken", readCookie(CSRF_COOKIE) ?? "");
  }
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, { ...init, method, headers, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "network", "Server bilan aloqa yo‘q. Internetni tekshiring.");
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    if (response.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event(SESSION_EXPIRED));
    throw new ApiError(response.status, error?.code ?? "error", error?.message ?? "Xatolik yuz berdi.", error?.details);
  }
  return body as T;
}

type Query = Record<string, string | number | boolean | undefined | null>;
export function qs(params: Query): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "" && value !== false) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

const body = (data: unknown) => JSON.stringify(data);
const send = <T>(path: string, method: string, data?: unknown) =>
  request<T>(path, { method, body: data === undefined ? undefined : body(data) });

export const api = {
  // auth
  me: () => request<StaffMe>("/auth/me/"),
  login: (username: string, password: string) => send<StaffMe>("/auth/login/", "POST", { username, password }),
  logout: () => send<{ ok: true }>("/auth/logout/", "POST"),
  changePassword: (current_password: string, new_password: string) =>
    send<{ ok: true }>("/auth/password/", "POST", { current_password, new_password }),

  overview: (days: number) => request<Overview>(`/analytics/overview/${qs({ days })}`),

  // orders
  orders: (params: Query) => request<Paginated<OrderListItem>>(`/orders/${qs(params)}`),
  orderCounts: () => request<Record<OrderStatus | "ALL", number>>("/orders/counts/"),
  order: (number: string) => request<OrderDetail>(`/orders/${encodeURIComponent(number)}/`),
  changeStatus: (number: string, data: { status: OrderStatus; note?: string; cancel_reason?: string }) =>
    send<OrderDetail>(`/orders/${encodeURIComponent(number)}/status/`, "POST", data),
  addNote: (number: string, text: string) =>
    send<OrderDetail["notes"][number]>(`/orders/${encodeURIComponent(number)}/notes/`, "POST", { text }),

  // catalog
  categories: () => request<Category[]>("/categories/"),
  createCategory: (data: Partial<Category>) => send<Category>("/categories/", "POST", data),
  updateCategory: (id: number, data: Partial<Category>) => send<Category>(`/categories/${id}/`, "PATCH", data),
  deleteCategory: (id: number) => send<void>(`/categories/${id}/`, "DELETE"),
  reorderCategories: (ids: number[]) => send<{ ok: true }>("/categories/reorder/", "POST", { ids }),
  uploadCategoryImage: (id: number, file: File) => {
    const form = new FormData();
    form.append("image", file);
    return request<Category>(`/categories/${id}/image/`, { method: "POST", body: form });
  },
  deleteCategoryImage: (id: number) => send<Category>(`/categories/${id}/image/`, "DELETE"),

  attributes: () => request<Attribute[]>("/attributes/"),
  createAttribute: (data: Partial<Attribute>) => send<Attribute>("/attributes/", "POST", data),
  updateAttribute: (id: number, data: Partial<Attribute>) => send<Attribute>(`/attributes/${id}/`, "PATCH", data),
  deleteAttribute: (id: number) => send<void>(`/attributes/${id}/`, "DELETE"),
  createValue: (attributeId: number, data: Partial<AttributeValue>) =>
    send<AttributeValue>(`/attributes/${attributeId}/values/`, "POST", data),
  updateValue: (id: number, data: Partial<AttributeValue>) => send<AttributeValue>(`/attribute-values/${id}/`, "PATCH", data),
  deleteValue: (id: number) => send<void>(`/attribute-values/${id}/`, "DELETE"),

  products: (params: Query) => request<Paginated<ProductListItem>>(`/products/${qs(params)}`),
  product: (id: number) => request<Product>(`/products/${id}/`),
  createProduct: (data: ProductInput) => send<Product>("/products/", "POST", data),
  updateProduct: (id: number, data: Partial<ProductInput>) => send<Product>(`/products/${id}/`, "PATCH", data),
  deleteProduct: (id: number) => send<void>(`/products/${id}/`, "DELETE"),

  createVariant: (productId: number, data: VariantInput) => send<Variant>(`/products/${productId}/variants/`, "POST", data),
  updateVariant: (id: number, data: Partial<VariantInput>) => send<Variant>(`/variants/${id}/`, "PATCH", data),
  deleteVariant: (id: number) => send<void>(`/variants/${id}/`, "DELETE"),
  setStock: (id: number, quantity: number, note: string) =>
    send<{ variant_id: number; quantity: number }>(`/variants/${id}/stock/`, "POST", { quantity, note }),
  movements: (id: number, page = 1) => request<Paginated<StockMovement>>(`/variants/${id}/movements/${qs({ page })}`),

  uploadImages: (productId: number, files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append("images", file));
    return request<ProductImage[]>(`/products/${productId}/images/`, { method: "POST", body: form });
  },
  reorderImages: (productId: number, ids: number[]) =>
    send<{ ok: true }>(`/products/${productId}/images/reorder/`, "POST", { ids }),
  updateImage: (id: number, data: Partial<Pick<ProductImage, "alt" | "color_value">>) =>
    send<ProductImage>(`/images/${id}/`, "PATCH", data),
  deleteImage: (id: number) => send<void>(`/images/${id}/`, "DELETE"),

  // customers
  customers: (params: Query) => request<Paginated<Customer>>(`/customers/${qs(params)}`),
  customer: (id: number) => request<Customer>(`/customers/${id}/`),
  setBlocked: (id: number, is_blocked: boolean) => send<Customer>(`/customers/${id}/`, "PATCH", { is_blocked }),

  // banners
  banners: () => request<Banner[]>("/banners/"),
  createBanner: (data: Partial<Banner>) => send<Banner>("/banners/", "POST", data),
  updateBanner: (id: number, data: Partial<Banner>) => send<Banner>(`/banners/${id}/`, "PATCH", data),
  deleteBanner: (id: number) => send<void>(`/banners/${id}/`, "DELETE"),
  uploadBannerImage: (id: number, file: File) => {
    const form = new FormData();
    form.append("image", file);
    return request<Banner>(`/banners/${id}/image/`, { method: "POST", body: form });
  },

  // staff & audit
  staff: () => request<StaffUser[]>("/staff/"),
  createStaff: (data: Partial<StaffUser> & { password: string }) => send<StaffUser>("/staff/", "POST", data),
  updateStaff: (id: number, data: Partial<StaffUser> & { password?: string }) => send<StaffUser>(`/staff/${id}/`, "PATCH", data),
  audit: (params: Query) => request<Paginated<AuditEntry>>(`/audit-logs/${qs(params)}`),

  settings: () => request<StoreSettings>("/settings/"),
  saveSettings: (data: Partial<StoreSettings>) => send<StoreSettings>("/settings/", "PUT", data),
};
