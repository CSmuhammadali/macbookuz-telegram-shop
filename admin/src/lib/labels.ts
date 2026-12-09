import type { OrderStatus, Role, StockMovement } from "./types";

export const STATUS_LABELS: Record<OrderStatus, string> = {
  NEW: "Yangi",
  CONFIRMED: "Tasdiqlangan",
  PROCESSING: "Tayyorlanmoqda",
  READY: "Tayyor",
  COMPLETED: "Yakunlangan",
  CANCELLED: "Bekor qilingan",
};

export const STATUS_TONES: Record<OrderStatus, string> = {
  NEW: "b-info",
  CONFIRMED: "b-warning",
  PROCESSING: "b-warning",
  READY: "b-success",
  COMPLETED: "b-neutral",
  CANCELLED: "b-danger",
};

/** Verb used on the button that moves an order into a status. */
export const STATUS_ACTIONS: Record<OrderStatus, string> = {
  NEW: "Yangi",
  CONFIRMED: "Tasdiqlash",
  PROCESSING: "Tayyorlashga o‘tkazish",
  READY: "Tayyor deb belgilash",
  COMPLETED: "Yakunlash",
  CANCELLED: "Bekor qilish",
};

export const ROLE_LABELS: Record<Role, string> = {
  SUPERADMIN: "Superadmin",
  MANAGER: "Menejer",
  OPERATOR: "Operator",
};

export const ROLE_HINTS: Record<Role, string> = {
  SUPERADMIN: "Hamma narsaga ruxsat: xodimlar, sozlamalar, audit jurnali.",
  MANAGER: "Katalog, ombor, buyurtmalar, mijozlar, bannerlar va moliyaviy ko‘rsatkichlar.",
  OPERATOR: "Buyurtmalarni qayta ishlash; katalog va mijozlarni faqat ko‘rish. Daromad ko‘rinmaydi.",
};

export const MOVEMENT_LABELS: Record<StockMovement["reason"], string> = {
  ORDER: "Buyurtma",
  ORDER_CANCELLED: "Buyurtma bekor qilindi",
  RESTOCK: "Kirim",
  ADJUSTMENT: "Tuzatish",
  INITIAL: "Boshlang‘ich",
};

export const PERMISSION_LABELS: Record<string, string> = {
  "dashboard.view": "Bosh sahifa",
  "analytics.view": "Moliyaviy ko‘rsatkichlar",
  "catalog.view": "Katalogni ko‘rish",
  "catalog.manage": "Katalogni boshqarish",
  "inventory.manage": "Omborni boshqarish",
  "orders.view": "Buyurtmalarni ko‘rish",
  "orders.manage": "Buyurtmalarni boshqarish",
  "customers.view": "Mijozlarni ko‘rish",
  "customers.manage": "Mijozlarni bloklash",
  "promotions.manage": "Bannerlar",
  "settings.view": "Sozlamalarni ko‘rish",
  "settings.manage": "Sozlamalarni o‘zgartirish",
  "staff.manage": "Xodimlar",
  "audit.view": "Audit jurnali",
};
