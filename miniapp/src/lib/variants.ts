import type { AttributeGroup, Condition, Variant } from "../types/api";

/**
 * Generic configuration selector logic. A "dimension" is any way variants
 * differ: each attribute (Chip, RAM, Colour…), plus condition and warranty.
 * Nothing here knows about MacBooks.
 */

export type DimensionKey = string;
export type Selection = Record<DimensionKey, string>;

export interface DimensionOption {
  key: string;
  label: string;
  colorHex?: string;
}

export interface Dimension {
  key: DimensionKey;
  label: string;
  kind: "text" | "color";
  options: DimensionOption[];
}

export type OptionState = "selected" | "available" | "out_of_stock" | "switch";

const attrKey = (id: number) => `a:${id}`;

export function variantSignature(variant: Variant, attributes: AttributeGroup[]): Selection {
  const signature: Selection = { condition: variant.condition, warranty: String(variant.warranty_months) };
  for (const group of attributes) {
    const value = group.values.find((v) => variant.value_ids.includes(v.id));
    if (value) signature[attrKey(group.id)] = String(value.id);
  }
  return signature;
}

export function buildDimensions(
  variants: Variant[],
  attributes: AttributeGroup[],
  labels: { condition: string; warranty: string; conditionName: (c: Condition) => string; months: (n: number) => string },
): Dimension[] {
  const dimensions: Dimension[] = [];
  for (const group of attributes) {
    const used = group.values.filter((value) => variants.some((v) => v.value_ids.includes(value.id)));
    // A value shared by every variant (e.g. the year) is not a choice; it is shown in specs instead.
    const distinct = used.filter((value) => !variants.every((v) => v.value_ids.includes(value.id)));
    if (distinct.length === 0) continue;
    dimensions.push({
      key: attrKey(group.id),
      label: group.name,
      kind: group.kind === "COLOR" ? "color" : "text",
      options: used.map((value) => ({ key: String(value.id), label: value.value, colorHex: value.color_hex || undefined })),
    });
  }
  const conditions = [...new Set(variants.map((v) => v.condition))];
  if (conditions.length > 1) {
    dimensions.push({
      key: "condition",
      label: labels.condition,
      kind: "text",
      options: conditions.map((c) => ({ key: c, label: labels.conditionName(c) })),
    });
  }
  const warranties = [...new Set(variants.map((v) => v.warranty_months))].sort((a, b) => a - b);
  if (warranties.length > 1) {
    dimensions.push({
      key: "warranty",
      label: labels.warranty,
      kind: "text",
      options: warranties.map((m) => ({ key: String(m), label: labels.months(m) })),
    });
  }
  return dimensions;
}

const inStock = (v: Variant) => v.stock_status !== "out_of_stock";

function matchesAll(signature: Selection, selection: Selection, dims: Dimension[], except?: DimensionKey) {
  return dims.every((d) => d.key === except || signature[d.key] === selection[d.key]);
}

export function optionState(
  variants: Variant[],
  attributes: AttributeGroup[],
  dims: Dimension[],
  selection: Selection,
  dim: DimensionKey,
  option: string,
): OptionState {
  if (selection[dim] === option) return "selected";
  const candidates = variants.filter((v) => {
    const sig = variantSignature(v, attributes);
    return sig[dim] === option && matchesAll(sig, selection, dims, dim);
  });
  if (candidates.length === 0) return "switch";
  return candidates.some(inStock) ? "available" : "out_of_stock";
}

/** Choose the variant that best keeps the user's other choices after they change one dimension. */
export function pickVariant(
  variants: Variant[],
  attributes: AttributeGroup[],
  dims: Dimension[],
  selection: Selection,
  dim: DimensionKey,
  option: string,
): Variant | undefined {
  let best: { variant: Variant; score: number } | undefined;
  for (const variant of variants) {
    const sig = variantSignature(variant, attributes);
    if (sig[dim] !== option) continue;
    // Earlier dimensions matter more (chip before colour), and stock beats everything but the explicit choice.
    let score = inStock(variant) ? 1000 : 0;
    dims.forEach((d, index) => {
      if (d.key !== dim && sig[d.key] === selection[d.key]) score += 100 - index;
    });
    if (!best || score > best.score || (score === best.score && variant.price < best.variant.price)) {
      best = { variant, score };
    }
  }
  return best?.variant;
}
