import { describe, expect, it } from "vitest";

import type { AttributeGroup, Variant } from "../types/api";
import { buildDimensions, optionState, pickVariant, variantSignature } from "./variants";

const attributes: AttributeGroup[] = [
  { id: 1, code: "chip", name: "Chip", kind: "TEXT", sort_order: 1, values: [
    { id: 10, value: "M4", color_hex: "", sort_order: 0 }, { id: 11, value: "M4 Pro", color_hex: "", sort_order: 1 }] },
  { id: 2, code: "color", name: "Rang", kind: "COLOR", sort_order: 2, values: [
    { id: 20, value: "Black", color_hex: "#000000", sort_order: 0 }, { id: 21, value: "Silver", color_hex: "#dddddd", sort_order: 1 }] },
  { id: 3, code: "year", name: "Yil", kind: "TEXT", sort_order: 0, values: [{ id: 30, value: "2024", color_hex: "", sort_order: 0 }] },
];

function variant(id: number, values: number[], price: number, stock: Variant["stock_status"] = "in_stock"): Variant {
  return {
    id, sku: `S${id}`, label: "", price, compare_at_price: null, discount_percent: 0, condition: "NEW",
    warranty_months: 12, value_ids: [30, ...values], stock_status: stock, max_quantity: 5, is_default: false,
  };
}

const variants = [
  variant(1, [10, 20], 100),
  variant(2, [10, 21], 100, "out_of_stock"),
  variant(3, [11, 20], 200),
];
const labels = { condition: "Holati", warranty: "Kafolat", conditionName: (c: string) => c, months: (n: number) => `${n}` };

describe("variant selection", () => {
  const dims = buildDimensions(variants, attributes, labels);

  it("builds only dimensions that actually vary", () => {
    expect(dims.map((d) => d.key)).toEqual(["a:1", "a:2"]);
    expect(dims[1]!.kind).toBe("color");
  });

  it("marks selected, available, out-of-stock and switching options", () => {
    const selection = variantSignature(variants[0]!, attributes);
    expect(optionState(variants, attributes, dims, selection, "a:1", "10")).toBe("selected");
    expect(optionState(variants, attributes, dims, selection, "a:2", "21")).toBe("out_of_stock");
    expect(optionState(variants, attributes, dims, selection, "a:1", "11")).toBe("available");
    const proSelection = variantSignature(variants[2]!, attributes);
    expect(optionState(variants, attributes, dims, proSelection, "a:2", "21")).toBe("switch");
  });

  it("keeps other choices when possible and switches otherwise", () => {
    const fromPro = variantSignature(variants[2]!, attributes);
    expect(pickVariant(variants, attributes, dims, fromPro, "a:1", "10")?.id).toBe(1);
    expect(pickVariant(variants, attributes, dims, fromPro, "a:2", "21")?.id).toBe(2);
  });
});
