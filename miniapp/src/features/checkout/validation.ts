import { isValidPhone } from "../../lib/format";
import type { DeliveryMethod } from "../../types/api";

export interface CheckoutForm {
  customer_name: string;
  phone: string;
  delivery_method: DeliveryMethod;
  address: string;
  note: string;
}

export type CheckoutErrors = Partial<Record<keyof CheckoutForm, "name" | "phone" | "address">>;

/** Same rules as the backend serializer, checked early for instant feedback. */
export function validateCheckout(form: CheckoutForm): CheckoutErrors {
  const errors: CheckoutErrors = {};
  const name = form.customer_name.trim();
  if (name.length < 2 || !/\p{L}/u.test(name)) errors.customer_name = "name";
  if (!isValidPhone(form.phone)) errors.phone = "phone";
  if (form.delivery_method === "DELIVERY" && form.address.trim().length < 5) errors.address = "address";
  return errors;
}

const KEY_STORAGE = "mbz.checkout.key";

/** One key per checkout attempt: retries after a network error reuse it, so the order is never duplicated. */
export function checkoutKey(): string {
  let key = sessionStorage.getItem(KEY_STORAGE);
  if (!key) {
    key = crypto.randomUUID();
    sessionStorage.setItem(KEY_STORAGE, key);
  }
  return key;
}

export function resetCheckoutKey(): void {
  sessionStorage.removeItem(KEY_STORAGE);
}
