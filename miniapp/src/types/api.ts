export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";
export type Condition = "NEW" | "USED";
export type OrderStatus = "NEW" | "CONFIRMED" | "PROCESSING" | "READY" | "COMPLETED" | "CANCELLED";
export type DeliveryMethod = "DELIVERY" | "PICKUP";

export interface Paginated<T> {
  count: number;
  page: number;
  pages: number;
  next: number | null;
  results: T[];
}

export interface ImageRef {
  id: number;
  url: string;
  thumb: string;
  alt: string;
  width: number;
  height: number;
  color_value_id: number | null;
}

export interface CategoryRef {
  id: number;
  slug: string;
  name: string;
}

export interface Category extends CategoryRef {
  description: string;
  image: string | null;
  product_count: number;
}

export interface ProductCard {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  category: CategoryRef;
  image: ImageRef | null;
  price: number;
  compare_at_price: number | null;
  discount_percent: number;
  stock_status: StockStatus;
  config: string;
  variants_count: number;
  conditions: Condition[];
  is_new: boolean;
  is_hit: boolean;
  is_featured: boolean;
  is_demo: boolean;
}

export interface AttributeValueOption {
  id: number;
  value: string;
  color_hex: string;
  sort_order: number;
}

export interface AttributeGroup {
  id: number;
  code: string;
  name: string;
  kind: "TEXT" | "COLOR";
  sort_order: number;
  values: AttributeValueOption[];
}

export interface Variant {
  id: number;
  sku: string;
  label: string;
  price: number;
  compare_at_price: number | null;
  discount_percent: number;
  condition: Condition;
  warranty_months: number;
  value_ids: number[];
  stock_status: StockStatus;
  max_quantity: number;
  is_default: boolean;
}

export interface SpecGroup {
  title: string;
  items: { label: string; value: string }[];
}

export interface ProductDetail extends ProductCard {
  description: string;
  specs: SpecGroup[];
  images: ImageRef[];
  variants: Variant[];
  attributes: AttributeGroup[];
  default_variant_id: number | null;
  related: ProductCard[];
}

export interface Banner {
  id: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  cta_label: string;
  image: string | null;
  theme: "LIGHT" | "DARK" | "BRAND";
  link: { type: "product" | "category"; slug: string } | { type: "url"; url: string } | null;
}

export interface HomeData {
  banners: Banner[];
  categories: Category[];
  featured: ProductCard[];
  popular: ProductCard[];
  new_arrivals: ProductCard[];
  offers: ProductCard[];
}

export interface Facets {
  price_min: number | null;
  price_max: number | null;
  attributes: { id: number; code: string; name: string; kind: "TEXT" | "COLOR"; values: { id: number; value: string; color_hex: string }[] }[];
  conditions: Condition[];
}

export interface StoreInfo {
  store_name: string;
  tagline: string;
  phone: string;
  phone_secondary: string;
  support_username: string;
  email: string;
  instagram_url: string;
  address: string;
  map_url: string;
  working_hours: string;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  delivery_fee: number | null;
  delivery_info: string;
  pickup_info: string;
  warranty_info: string;
  currency_code: string;
  currency_label: string;
  max_quantity_per_item: number;
}

export interface Profile {
  telegram_id: number;
  first_name: string;
  last_name: string;
  username: string;
  photo_url: string;
  language_code: string;
  full_name: string;
  phone: string;
  default_address: string;
  orders_count: number;
  active_orders_count: number;
  created_at: string;
}

export type CartProblem = "unavailable" | "out_of_stock" | "insufficient_stock" | null;

export interface CartLine {
  id: number;
  quantity: number;
  line_total: number;
  problem: CartProblem;
  available: number;
  max_quantity: number;
  product: { id: number; slug: string; name: string; image: ImageRef | null };
  variant: {
    id: number;
    sku: string;
    label: string;
    price: number;
    compare_at_price: number | null;
    condition: Condition;
    warranty_months: number;
    stock_status: StockStatus;
  };
}

export interface Cart {
  items: CartLine[];
  count: number;
  subtotal: number;
  has_problems: boolean;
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

export interface OrderSummary {
  number: string;
  status: OrderStatus;
  status_label: string;
  total: number;
  items_count: number;
  delivery_method: DeliveryMethod;
  created_at: string;
  preview_images: string[];
}

export interface OrderDetail extends OrderSummary {
  customer_name: string;
  phone: string;
  address: string;
  customer_note: string;
  subtotal: number;
  delivery_fee: number | null;
  cancel_reason: string;
  items: OrderItem[];
  events: { to_status: OrderStatus; created_at: string }[];
  can_cancel: boolean;
}

export interface CheckoutPayload {
  customer_name: string;
  phone: string;
  delivery_method: DeliveryMethod;
  address: string;
  note: string;
  idempotency_key: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
