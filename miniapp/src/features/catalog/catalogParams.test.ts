import { describe, expect, it } from "vitest";

import { activeFilterCount, readQuery, toggleValue } from "./catalogParams";

describe("catalog URL params", () => {
  it("reads only known params", () => {
    const query = readQuery(new URLSearchParams("category=iphone&search=pro&evil=1&in_stock=true"));
    expect(query).toEqual({ category: "iphone", search: "pro", in_stock: "true" });
  });

  it("counts filters, treating a price range as one", () => {
    expect(activeFilterCount(new URLSearchParams("min_price=1&max_price=2&values=3,4&search=x"))).toBe(3);
  });

  it("toggles attribute values in a CSV", () => {
    expect(toggleValue("1,2", 2)).toBe("1");
    expect(toggleValue(null, 5)).toBe("5");
  });
});
