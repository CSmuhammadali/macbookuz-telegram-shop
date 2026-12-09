export type Role = "SUPERADMIN" | "MANAGER" | "OPERATOR";
export type OrderStatus = "NEW" | "CONFIRMED" | "PROCESSING" | "READY" | "COMPLETED" | "CANCELLED";
export type DeliveryMethod = "DELIVERY" | "PICKUP";
export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";
export type Condition = "NEW" | "USED";

export interface Paginated<T> {
  count: number;
  page: number;
  pages: number;
  next: number | null;
  results: T[];
}

export interface StaffMe {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  display_name: string;
  role: Role;
  permissions: string[];
}

export interface Overview {
  days: number;
  show_money: boolean;
  totals: {
    orders_total: number;
    orders_today: number;
    orders_period: number;
    completed_count: number;
    pending_count: number;
    new_count: number;
    cancelled_count: number;
    revenue_total?: number;
    revenue_period?: number;
    pipeline_value?: number;
    average_order_value?: number;
  };
  status_breakdown: Record<OrderStatus, number>;
  inventory: {
    products_active: number;
    products_in_stock: number;
    variants_in_stock: number;
    units_in_stock: number;
    out_of_stock_variants: number;
    low_stock_count: number;
  };
  low_stock: { variant_id: number; product_id: number; product_name: string; label: string; sku: string; quantity: number }[];
  best_sellers: { product_id: number | null; product_name: string; units: number; orders: number; revenue: number | null }[];
  series: { date: string; orders: number; order_value?: number; revenue?: number }[];
  recent_orders: { number: string; status: OrderStatus; customer_name: string; total: number; created_at: string; items_count: number }[];
  generated_at: string;
}

export interface OrderListItem {
  number: string;
  status: OrderStatus;
  status_label: string;
  customer_id: number;
  customer_name: string;
  customer_username: string;
  phone: string;
  delivery_method: DeliveryMethod;
  total: number;
  items_count: number;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: number;
  product_name: string;
  product_slug: string;
  variant_label: string;
  sku: string;
  attributes: { name: string; value: string }[];
  condition: Condition | "";
  warranty_months: number;
  image: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderDetail extends OrderListItem {
  address: string;
  customer_note: string;
  subtotal: number;
  delivery_fee: number | null;
  cancel_reason: string;
  language: string;
  items: OrderItem[];
  events: { id: number; from_status: OrderStatus | ""; to_status: OrderStatus; actor_name: string; by_customer: boolean; note: string; created_at: string }[];
  notes: { id: number; text: string; author_name: string; created_at: string }[];
  allowed_transitions: OrderStatus[];
  customer: { id: number; telegram_id: number; username: string; display_name: string; photo_url: string; orders_count: number };
}

export interface Category {
  id: number;
  name: string;
  name_ru: string;
  slug: string;
  description: string;
  description_ru: string;
  image: string | null;
  sort_order: number;
  is_active: boolean;
  product_count: number;
}

export interface AttributeValue {
  id: number;
  attribute: number;
  value: string;
  value_ru: string;
  color_hex: string;
  sort_order: number;
  variants_count: number;
}

export interface Attribute {
  id: number;
  code: string;
  name: string;
  name_ru: string;
  kind: "TEXT" | "COLOR";
  sort_order: number;
  is_filterable: boolean;
  values: AttributeValue[];
}

export interface ProductImage {
  id: number;
  url: string;
  thumb: string;
  alt: string;
  color_value: number | null;
  width: number;
  height: number;
  sort_order: number;
}

export interface Variant {
  id: number;
  product: number;
  sku: string;
  label: string;
  value_ids: number[];
  condition: Condition;
  warranty_months: number;
  price: number;
  compare_at_price: number | null;
  discount_percent: number;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
  quantity: number;
  threshold: number | null;
  stock_status: StockStatus;
}

export interface VariantInput {
  sku?: string;
  value_ids: number[];
  condition: Condition;
  warranty_months: number;
  price: number;
  compare_at_price: number | null;
  is_active: boolean;
  is_default: boolean;
  stock?: number;
  low_stock_threshold?: number | null;
}

export interface ProductListItem {
  id: number;
  name: string;
  slug: string;
  category: number;
  category_name: string;
  image: string | null;
  price_min: number | null;
  price_max: number | null;
  stock_total: number;
  variants_count: number;
  sold: number;
  is_active: boolean;
  is_featured: boolean;
  is_new: boolean;
  is_hit: boolean;
  is_demo: boolean;
  updated_at: string;
}

export interface SpecGroup {
  title: string;
  items: { label: string; value: string }[];
}

export interface Product {
  id: number;
  category: number;
  category_name: string;
  name: string;
  name_ru: string;
  slug: string;
  subtitle: string;
  subtitle_ru: string;
  description: string;
  description_ru: string;
  specs: SpecGroup[];
  is_active: boolean;
  is_featured: boolean;
  is_new: boolean;
  is_hit: boolean;
  is_demo: boolean;
  sort_order: number;
  images: ProductImage[];
  variants: Variant[];
  created_at: string;
  updated_at: string;
}

export type ProductInput = Pick<
  Product,
  "category" | "name" | "name_ru" | "slug" | "subtitle" | "subtitle_ru" | "description" | "description_ru" | "specs" | "is_active" | "is_featured" | "is_new" | "is_hit" | "sort_order"
>;

export interface StockMovement {
  id: number;
  delta: number;
  quantity_after: number;
  reason: "ORDER" | "ORDER_CANCELLED" | "RESTOCK" | "ADJUSTMENT" | "INITIAL";
  note: string;
  actor_name: string;
  order_number: string;
  created_at: string;
}

export interface Customer {
  id: number;
  telegram_id: number;
  display_name: string;
  first_name: string;
  last_name: string;
  username: string;
  photo_url: string;
  language_code: string;
  is_premium: boolean;
  full_name: string;
  phone: string;
  default_address: string;
  is_blocked: boolean;
  created_at: string;
  last_seen_at: string | null;
  orders_count: number;
  completed_count: number;
  total_spent: number;
  last_order_at: string | null;
}

export interface Banner {
  id: number;
  eyebrow: string;
  eyebrow_ru: string;
  title: string;
  title_ru: string;
  subtitle: string;
  subtitle_ru: string;
  cta_label: string;
  cta_label_ru: string;
  image: string | null;
  theme: "LIGHT" | "DARK" | "BRAND";
  link_type: "NONE" | "PRODUCT" | "CATEGORY" | "URL";
  product: number | null;
  product_name: string;
  category: number | null;
  category_name: string;
  url: string;
  is_active: boolean;
  is_demo: boolean;
  sort_order: number;
  starts_at: string | null;
  ends_at: string | null;
}

export interface StaffUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  phone: string;
  role: Role;
  is_active: boolean;
  permissions: string[];
  last_login: string | null;
  date_joined: string;
}

export interface AuditEntry {
  id: number;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  changes: Record<string, [unknown, unknown]> | null;
  ip_address: string | null;
  created_at: string;
}

export interface StoreSettings {
  store_name: string;
  tagline: string;
  tagline_ru: string;
  phone: string;
  phone_secondary: string;
  support_username: string;
  email: string;
  instagram_url: string;
  address: string;
  address_ru: string;
  map_url: string;
  working_hours: string;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  delivery_fee: number | null;
  delivery_info: string;
  delivery_info_ru: string;
  pickup_info: string;
  pickup_info_ru: string;
  warranty_info: string;
  warranty_info_ru: string;
  currency_code: string;
  currency_label: string;
  currency_label_ru: string;
  low_stock_threshold: number;
  max_quantity_per_item: number;
  orders_chat_id: string;
  updated_at: string;
}
