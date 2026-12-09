import type { ProductQuery } from "../../services/api";

/** Filters live in the URL so they survive back navigation and can be linked from banners. */
export const FILTER_KEYS = ["min_price", "max_price", "in_stock", "condition", "values", "discounted", "featured", "is_new"] as const;
export const SORTS = ["popular", "price_asc", "price_desc", "newest"] as const;
export type Sort = (typeof SORTS)[number];

export function readQuery(params: URLSearchParams): ProductQuery {
  const query: ProductQuery = {};
  for (const key of ["search", "category", "ordering", ...FILTER_KEYS]) {
    const value = params.get(key);
    if (value) query[key] = value;
  }
  return query;
}

export function activeFilterCount(params: URLSearchParams): number {
  let count = 0;
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (!value) continue;
    if (key === "values") count += value.split(",").filter(Boolean).length;
    else if (key === "max_price" && params.get("min_price")) continue; // price range counts once
    else count += 1;
  }
  return count;
}

export function toggleValue(csv: string | null, id: number): string {
  const set = new Set((csv ?? "").split(",").filter(Boolean));
  const key = String(id);
  if (set.has(key)) set.delete(key);
  else set.add(key);
  return [...set].join(",");
}
