import { beforeEach, describe, expect, it } from "vitest";

import { checkoutKey, resetCheckoutKey, validateCheckout, type CheckoutForm } from "./validation";

const base: CheckoutForm = { customer_name: "Aziz Karimov", phone: "+998 90 123 45 67", delivery_method: "DELIVERY", address: "Toshkent, Chilonzor 5", note: "" };

describe("checkout validation", () => {
  it("accepts a complete form", () => {
    expect(validateCheckout(base)).toEqual({});
  });

  it("flags short names, partial phones and missing delivery address", () => {
    expect(validateCheckout({ ...base, customer_name: "1", phone: "+998 90 12", address: "" })).toEqual({
      customer_name: "name",
      phone: "phone",
      address: "address",
    });
  });

  it("does not require an address for pickup", () => {
    expect(validateCheckout({ ...base, delivery_method: "PICKUP", address: "" })).toEqual({});
  });
});

describe("idempotency key", () => {
  beforeEach(() => sessionStorage.clear());

  it("is stable until reset", () => {
    const first = checkoutKey();
    expect(checkoutKey()).toBe(first);
    resetCheckoutKey();
    expect(checkoutKey()).not.toBe(first);
  });
});
