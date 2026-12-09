import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { useAuth } from "../app/auth";
import { Icon } from "../components/Icon";
import { Button, ErrorBox, Loader, Modal, PageHead, StatusBadge, TextArea, useToast } from "../components/ui";
import { api } from "../lib/api";
import { date, money, phone } from "../lib/format";
import { STATUS_ACTIONS, STATUS_LABELS } from "../lib/labels";
import type { OrderDetail, OrderStatus } from "../lib/types";

export function OrderDetailPage() {
  const { number = "" } = useParams();
  const order = useQuery({ queryKey: ["order", number], queryFn: () => api.order(number) });
  if (order.isPending) return <Loader />;
  if (order.isError) return <ErrorBox error={order.error} onRetry={() => order.refetch()} />;
  return <OrderView order={order.data} />;
}

function OrderView({ order }: { order: OrderDetail }) {
  const { can } = useAuth();
  const client = useQueryClient();
  const toast = useToast();
  const [target, setTarget] = useState<OrderStatus | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [note, setNote] = useState("");
  const manage = can("orders.manage");

  const refresh = (data: OrderDetail) => {
    client.setQueryData(["order", order.number], data);
    client.invalidateQueries({ queryKey: ["orders"] });
    client.invalidateQueries({ queryKey: ["order-counts"] });
    client.invalidateQueries({ queryKey: ["overview"] });
  };

  const changeStatus = useMutation({
    mutationFn: () => api.changeStatus(order.number, { status: target!, note: statusNote, cancel_reason: cancelReason }),
    onSuccess: (data) => {
      refresh(data);
      toast.success(`Holat: ${STATUS_LABELS[data.status]}. Mijozga xabar navbatga qo‘yildi.`);
      setTarget(null);
      setStatusNote("");
      setCancelReason("");
    },
    onError: toast.error,
  });

  const addNote = useMutation({
    mutationFn: () => api.addNote(order.number, note.trim()),
    onSuccess: (created) => {
      client.setQueryData<OrderDetail>(["order", order.number], { ...order, notes: [...order.notes, created] });
      setNote("");
      toast.success("Izoh qo‘shildi");
    },
    onError: toast.error,
  });

  const forward = order.allowed_transitions.filter((s) => s !== "CANCELLED");
  const canCancel = order.allowed_transitions.includes("CANCELLED");

  return (
    <div className="page">
      <PageHead
        back={
          <Link to="/orders" className="crumb">
            <Icon name="chevronLeft" size={16} /> Buyurtmalar
          </Link>
        }
        title={
          <span className="row" style={{ gap: 12 }}>
            <span className="tabular">{order.number}</span>
            <StatusBadge status={order.status} />
          </span>
        }
        subtitle={`${date(order.created_at)} · ${order.items_count} ta mahsulot · ${order.language === "ru" ? "Rus tilida" : "O‘zbek tilida"}`}
        actions={
          manage && (
            <>
              {forward.map((status, index) => (
                <Button key={status} variant={index === 0 ? "primary" : "secondary"} onClick={() => setTarget(status)}>
                  {STATUS_ACTIONS[status]}
                </Button>
              ))}
              {canCancel && (
                <Button variant="danger" onClick={() => setTarget("CANCELLED")}>
                  Bekor qilish
                </Button>
              )}
            </>
          )
        }
      />

      <div className="split">
        <div className="stack">
          <div className="card">
            <div className="card-head"><h2>Mahsulotlar</h2></div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Mahsulot</th>
                    <th className="num">Soni</th>
                    <th className="num">Jami</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ minWidth: 220 }}>
                        <div className="cell-main" style={{ alignItems: "flex-start" }}>
                          {item.image ? <img className="thumb" src={item.image} alt="" /> : <span className="thumb" />}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 650 }}>{item.product_name}</div>
                            <div className="small muted">{item.variant_label}</div>
                            <div className="small muted">
                              {item.condition === "USED" ? "Ishlatilgan" : "Yangi"}
                              {item.warranty_months > 0 ? ` · Kafolat ${item.warranty_months} oy` : " · Kafolatsiz"}
                              {" · "}
                              <span className="tabular">{item.sku}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="num">{item.quantity}</td>
                      <td className="num nowrap">
                        <div className="strong">{money(item.line_total)}</div>
                        {item.quantity > 1 && <div className="small muted">{money(item.unit_price)} × {item.quantity}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card-body">
              <dl className="kv" style={{ maxWidth: 360, marginLeft: "auto" }}>
                <dt>Mahsulotlar</dt>
                <dd className="tabular" style={{ textAlign: "right" }}>{money(order.subtotal)}</dd>
                <dt>Yetkazib berish</dt>
                <dd className="tabular" style={{ textAlign: "right" }}>
                  {order.delivery_fee === null ? "Kelishiladi" : order.delivery_fee === 0 ? "Bepul" : money(order.delivery_fee)}
                </dd>
                <dt style={{ fontWeight: 700, color: "var(--text)" }}>Jami</dt>
                <dd className="tabular" style={{ textAlign: "right", fontSize: 17, fontWeight: 750 }}>{money(order.total)}</dd>
              </dl>
              <p className="small muted" style={{ textAlign: "right", marginTop: 6 }}>Narxlar buyurtma paytidagi holatda saqlangan.</p>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h2>Ichki izohlar</h2>
                <p>Faqat xodimlar ko‘radi, mijozga yuborilmaydi.</p>
              </div>
            </div>
            <div className="card-body stack">
              {order.notes.length === 0 && <p className="muted">Hali izoh yo‘q.</p>}
              {order.notes.map((n) => (
                <div key={n.id} style={{ padding: "10px 12px", borderRadius: 10, background: "var(--surface-2)" }}>
                  <div className="small muted">
                    <b style={{ color: "var(--text)" }}>{n.author_name}</b> · {date(n.created_at)}
                  </div>
                  <p style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>{n.text}</p>
                </div>
              ))}
              {manage && (
                <form
                  className="stack"
                  style={{ gap: 8 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (note.trim()) addNote.mutate();
                  }}
                >
                  <TextArea label="Yangi izoh" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: mijoz ertaga 15:00 da qo‘ng‘iroq qilishni so‘radi" />
                  <div>
                    <Button type="submit" loading={addNote.isPending} disabled={!note.trim()}>
                      Izoh qo‘shish
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head"><h2>Mijoz</h2></div>
            <div className="card-body stack" style={{ gap: 12 }}>
              <dl className="kv">
                <dt>Ism</dt>
                <dd>{order.customer_name}</dd>
                <dt>Telefon</dt>
                <dd>
                  <a href={`tel:${order.phone}`} className="tabular" style={{ color: "var(--brand)" }}>{phone(order.phone)}</a>
                </dd>
                <dt>Telegram</dt>
                <dd>
                  {order.customer.username ? (
                    <a href={`https://t.me/${order.customer.username}`} target="_blank" rel="noreferrer noopener" style={{ color: "var(--brand)" }}>
                      @{order.customer.username}
                    </a>
                  ) : (
                    <span className="muted">username yo‘q · ID {order.customer.telegram_id}</span>
                  )}
                </dd>
                <dt>Buyurtmalari</dt>
                <dd>{order.customer.orders_count} ta</dd>
              </dl>
              {can("customers.view") && (
                <Link to={`/customers/${order.customer.id}`} className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }}>
                  Mijoz profili
                </Link>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-head"><h2>Qabul qilish</h2></div>
            <div className="card-body">
              <dl className="kv">
                <dt>Usul</dt>
                <dd>{order.delivery_method === "DELIVERY" ? "Yetkazib berish" : "Do‘kondan olib ketish"}</dd>
                {order.address && (
                  <>
                    <dt>Manzil</dt>
                    <dd>{order.address}</dd>
                  </>
                )}
                <dt>To‘lov</dt>
                <dd>Menejer bilan kelishiladi</dd>
                {order.customer_note && (
                  <>
                    <dt>Mijoz izohi</dt>
                    <dd style={{ whiteSpace: "pre-wrap" }}>{order.customer_note}</dd>
                  </>
                )}
                {order.cancel_reason && (
                  <>
                    <dt>Bekor sababi</dt>
                    <dd>{order.cancel_reason}</dd>
                  </>
                )}
              </dl>
            </div>
          </div>

          <div className="card">
            <div className="card-head"><h2>Tarix</h2></div>
            <div className="card-body">
              <ol className="stack" style={{ gap: 14 }}>
                {[...order.events].reverse().map((event) => (
                  <li key={event.id} className="row" style={{ alignItems: "flex-start" }}>
                    <span style={{ width: 8, height: 8, marginTop: 6, borderRadius: "50%", background: "var(--brand)", flex: "none" }} />
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {event.from_status ? `${STATUS_LABELS[event.from_status]} → ` : ""}
                        {STATUS_LABELS[event.to_status]}
                      </div>
                      <div className="small muted">
                        {event.actor_name} · {date(event.created_at)}
                      </div>
                      {event.note && <div className="small" style={{ marginTop: 2 }}>{event.note}</div>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={target !== null}
        onClose={() => setTarget(null)}
        title={target === "CANCELLED" ? "Buyurtmani bekor qilish" : `Holatni o‘zgartirish: ${target ? STATUS_LABELS[target] : ""}`}
        footer={
          <>
            <Button onClick={() => setTarget(null)}>Yopish</Button>
            <Button
              variant={target === "CANCELLED" ? "danger" : "primary"}
              loading={changeStatus.isPending}
              disabled={target === "CANCELLED" && !cancelReason.trim()}
              onClick={() => changeStatus.mutate()}
            >
              {target ? STATUS_ACTIONS[target] : ""}
            </Button>
          </>
        }
      >
        <div className="stack" style={{ gap: 14 }}>
          <p className="muted">
            {STATUS_LABELS[order.status]} → <b style={{ color: "var(--text)" }}>{target ? STATUS_LABELS[target] : ""}</b>. Mijozga Telegram orqali xabar yuboriladi.
          </p>
          {target === "CANCELLED" && (
            <>
              <div className="notice warning">Bekor qilinganda mahsulotlar omborga avtomatik qaytariladi.</div>
              <TextArea label="Bekor qilish sababi (mijozga ko‘rinadi)" value={cancelReason} maxLength={300} onChange={(e) => setCancelReason(e.target.value)} />
            </>
          )}
          <TextArea label="Ichki izoh (ixtiyoriy)" value={statusNote} maxLength={300} onChange={(e) => setStatusNote(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
}
