import type { DeliveryMethod, StoreInfo } from "../../types/api";

/** Mirrors the backend: pickup is free; delivery uses the configured fee (null = agreed by phone). */
export function deliveryFee(store: StoreInfo | undefined, method: DeliveryMethod): number | null {
  if (method === "PICKUP") return 0;
  return store?.delivery_fee ?? null;
}
