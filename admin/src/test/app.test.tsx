import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { App, createQueryClient } from "../app/App";
import { routes } from "../app/router";

const OPERATOR = {
  id: 7,
  username: "operator1",
  first_name: "Aziz",
  last_name: "",
  display_name: "Aziz",
  role: "OPERATOR",
  permissions: ["dashboard.view", "catalog.view", "orders.view", "orders.manage", "customers.view", "settings.view"],
};

const ORDER = {
  number: "MZ-261209-0001",
  status: "NEW",
  status_label: "Yangi",
  customer_id: 3,
  customer_name: "Test Mijoz",
  customer_username: "test_user",
  phone: "+998901234567",
  delivery_method: "PICKUP",
  total: 15_000_000,
  items_count: 1,
  created_at: "2026-12-09T10:00:00Z",
};

const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

function mockBackend({ loggedIn }: { loggedIn: boolean }) {
  let session = loggedIn;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/v1/admin", "");
    if (path === "/auth/me/") return session ? json(200, OPERATOR) : json(401, { error: { code: "not_authenticated", message: "Kirish kerak" } });
    if (path === "/auth/csrf/") {
      document.cookie = "mbz_csrftoken=t; path=/";
      return json(200, { ok: true });
    }
    if (path === "/auth/login/") {
      const { password } = JSON.parse(String(init?.body));
      if (password !== "right-password") return json(400, { error: { code: "invalid_credentials", message: "Login yoki parol noto‘g‘ri." } });
      session = true;
      return json(200, OPERATOR);
    }
    if (path === "/orders/counts/") return json(200, { ALL: 1, NEW: 1, CONFIRMED: 0, PROCESSING: 0, READY: 0, COMPLETED: 0, CANCELLED: 0 });
    if (path.startsWith("/orders/?")) return json(200, { count: 1, page: 1, pages: 1, next: null, results: [ORDER] });
    return json(404, { error: { code: "not_found", message: "Topilmadi" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderApp(path: string) {
  return render(<App client={createQueryClient()} createRouter={() => createMemoryRouter(routes, { initialEntries: [path] })} />);
}

describe("admin app", () => {
  it("shows the login form without a session and rejects a wrong password", async () => {
    mockBackend({ loggedIn: false });
    renderApp("/orders");
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Login"), "operator1");
    await user.type(screen.getByLabelText("Parol"), "wrong");
    await user.click(screen.getByRole("button", { name: /Kirish/ }));
    expect(await screen.findByText("Login yoki parol noto‘g‘ri.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Parol"), "right-password");
    await user.click(screen.getByRole("button", { name: /Kirish/ }));
    expect(await screen.findByText("MZ-261209-0001")).toBeInTheDocument();
  });

  it("shows only the sections an operator may use", async () => {
    mockBackend({ loggedIn: true });
    renderApp("/orders");
    const nav = await screen.findByRole("navigation");
    expect(within(nav).getByText("Buyurtmalar")).toBeInTheDocument();
    expect(within(nav).getByText("Mahsulotlar")).toBeInTheDocument();
    expect(within(nav).queryByText("Xodimlar")).not.toBeInTheDocument();
    expect(within(nav).queryByText("Audit jurnali")).not.toBeInTheDocument();
    expect(await screen.findByText("Test Mijoz")).toBeInTheDocument();
  });

  it("blocks a direct link to a page outside the role", async () => {
    const fetchMock = mockBackend({ loggedIn: true });
    renderApp("/staff");
    expect(await screen.findByText("Ruxsat yo‘q")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/staff/"))).toBe(false);
  });
});
