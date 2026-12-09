import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";

import { ErrorBox, PageHead, Pagination, SearchInput, Skeleton, StatusBadge } from "../components/ui";
import { api } from "../lib/api";
import { date, money, phone } from "../lib/format";
import { useListParams, useSearchParam } from "../lib/hooks";
import { STATUS_LABELS } from "../lib/labels";
import type { OrderStatus } from "../lib/types";

const TABS: (OrderStatus | "")[] = ["", "NEW", "CONFIRMED", "PROCESSING", "READY", "COMPLETED", "CANCELLED"];

export function OrdersPage() {
  const navigate = useNavigate();
  const list = useListParams();
  const [search, setSearch] = useSearchParam(list);
  const status = list.get("status");
  const params = {
    page: list.page,
    status,
    search: list.get("search"),
    delivery_method: list.get("delivery_method"),
    date_from: list.get("date_from"),
    date_to: list.get("date_to"),
    customer: list.get("customer"),
  };
  const orders = useQuery({ queryKey: ["orders", params], queryFn: () => api.orders(params), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  const counts = useQuery({ queryKey: ["order-counts"], queryFn: api.orderCounts, refetchInterval: 60_000 });

  return (
    <div className="page">
      <PageHead title="Buyurtmalar" subtitle="Yangi buyurtmalar har daqiqada avtomatik yangilanadi." />
      <div className="card">
        <div className="tabs" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab || "all"}
              type="button"
              role="tab"
              aria-selected={status === tab}
              className={`tab ${status === tab ? "active" : ""}`}
              onClick={() => list.set({ status: tab })}
            >
              {tab ? STATUS_LABELS[tab] : "Barchasi"}
              <span className="n">{counts.data?.[tab || "ALL"] ?? "·"}</span>
            </button>
          ))}
        </div>
        <div className="toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Raqam, ism, telefon yoki @username" />
          <select className="select" aria-label="Qabul qilish usuli" value={list.get("delivery_method")} onChange={(e) => list.set({ delivery_method: e.target.value })}>
            <option value="">Barcha usullar</option>
            <option value="DELIVERY">Yetkazib berish</option>
            <option value="PICKUP">Olib ketish</option>
          </select>
          <input className="input" style={{ width: 150 }} type="date" aria-label="Sanadan" value={list.get("date_from")} onChange={(e) => list.set({ date_from: e.target.value })} />
          <input className="input" style={{ width: 150 }} type="date" aria-label="Sanagacha" value={list.get("date_to")} onChange={(e) => list.set({ date_to: e.target.value })} />
          {list.get("customer") && (
            <button type="button" className="chip active" onClick={() => list.set({ customer: "" })}>
              Bitta mijoz ✕
            </button>
          )}
        </div>
        {orders.isError ? (
          <div className="card-body"><ErrorBox error={orders.error} onRetry={() => orders.refetch()} /></div>
        ) : (
          <div className="table-wrap" style={{ opacity: orders.isPlaceholderData ? 0.6 : 1, transition: "opacity 150ms" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Raqam</th>
                  <th>Mijoz</th>
                  <th>Telefon</th>
                  <th>Usul</th>
                  <th>Holat</th>
                  <th className="num">Mahsulot</th>
                  <th className="num">Summa</th>
                  <th>Sana</th>
                </tr>
              </thead>
              <tbody>
                {orders.isPending &&
                  Array.from({ length: 6 }, (_, i) => (
                    <tr key={i}>
                      <td colSpan={8}><Skeleton height={18} /></td>
                    </tr>
                  ))}
                {orders.data?.results.length === 0 && (
                  <tr>
                    <td colSpan={8} className="empty-row">Buyurtmalar topilmadi.</td>
                  </tr>
                )}
                {orders.data?.results.map((order) => (
                  <tr key={order.number} className="clickable" onClick={() => navigate(`/orders/${order.number}`)}>
                    <td className="strong tabular nowrap">{order.number}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{order.customer_name}</div>
                      {order.customer_username && <div className="small muted">@{order.customer_username}</div>}
                    </td>
                    <td className="tabular nowrap">{phone(order.phone)}</td>
                    <td className="nowrap">{order.delivery_method === "DELIVERY" ? "Yetkazish" : "Olib ketish"}</td>
                    <td><StatusBadge status={order.status} /></td>
                    <td className="num">{order.items_count}</td>
                    <td className="num strong">{money(order.total)}</td>
                    <td className="muted nowrap">{date(order.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {orders.data && <Pagination page={orders.data.page} pages={orders.data.pages} count={orders.data.count} onPage={(page) => list.set({ page })} />}
      </div>
    </div>
  );
}
