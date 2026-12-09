import { describe, expect, it, vi } from "vitest";

import { api, ApiError, qs, SESSION_EXPIRED } from "../lib/api";

const json = (status: number, data: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

describe("admin api client", () => {
  it("fetches a CSRF cookie before the first unsafe request and sends it back", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/auth/csrf/")) {
        document.cookie = "mbz_csrftoken=tok123; path=/";
        return json(200, { ok: true });
      }
      return json(200, { id: 1, username: "u", permissions: [] });
    }));

    await api.login("u", "p");

    expect(calls[0]!.url).toBe("/api/v1/admin/auth/csrf/");
    expect(calls[1]!.url).toBe("/api/v1/admin/auth/login/");
    const headers = new Headers(calls[1]!.init!.headers);
    expect(headers.get("X-CSRFToken")).toBe("tok123");
    expect(calls[1]!.init!.credentials).toBe("same-origin");
  });

  it("does not request CSRF for safe methods", async () => {
    const fetchMock = vi.fn(async () => json(200, []));
    vi.stubGlobal("fetch", fetchMock);
    await api.categories();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("flattens validation errors per field", async () => {
    document.cookie = "mbz_csrftoken=t; path=/";
    vi.stubGlobal("fetch", vi.fn(async () =>
      json(400, { error: { code: "invalid", message: "Ma’lumotlar noto‘g‘ri.", details: { price: ["Narx musbat bo‘lishi kerak."], non_field_errors: ["Bunday konfiguratsiya bor."] } } }),
    ));
    const error = await api.createVariant(1, { price: 0 } as never).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.fieldErrors.price).toBe("Narx musbat bo‘lishi kerak.");
    expect(error.display).toBe("Bunday konfiguratsiya bor.");
  });

  it("announces an expired session on 401 outside auth endpoints only", async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED, listener);
    vi.stubGlobal("fetch", vi.fn(async () => json(401, { error: { code: "not_authenticated", message: "Kirish talab qilinadi." } })));

    await api.orders({}).catch(() => undefined);
    expect(listener).toHaveBeenCalledTimes(1);
    await api.me().catch(() => undefined);
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_EXPIRED, listener);
  });

  it("maps network failures to a readable error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const error = await api.categories().catch((e) => e);
    expect(error.code).toBe("network");
  });

  it("builds query strings without empty values", () => {
    expect(qs({ page: 2, search: "", status: undefined, demo: false, category: 3 })).toBe("?page=2&category=3");
    expect(qs({})).toBe("");
  });
});
