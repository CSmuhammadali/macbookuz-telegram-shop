import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";

import { useAuth } from "../app/auth";
import { Icon } from "../components/Icon";
import { Badge, Button, ErrorBox, Loader, PageHead, Pagination, SearchInput, Skeleton, StatusBadge, useConfirm, useToast } from "../components/ui";
import { api } from "../lib/api";
import { date, initials, money, phone } from "../lib/format";
import { useListParams, useSearchParam } from "../lib/hooks";

export function CustomersPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const list = useListParams();
  const [search, setSearch] = useSearchParam(list);
  const params = { page: list.page, search: list.get("search"), filter: list.get("filter"), ordering: list.get("ordering") };
  const customers = useQuery({ queryKey: ["customers", params], queryFn: () => api.customers(params), placeholderData: keepPreviousData });
  const showMoney = can("analytics.view");

  return (
    <div className="page">
      <PageHead title="Mijozlar" subtitle="Mini App’ni ochgan Telegram foydalanuvchilari." />
      <div className="card">
        <div className="toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Ism, telefon, @username yoki Telegram ID" />
          <select className="select" aria-label="Filtr" value={list.get("filter")} onChange={(e) => list.set({ filter: e.target.value })}>
            <option value="">Barcha mijozlar</option>
            <option value="buyers">Buyurtma berganlar</option>
            <option value="blocked">Bloklanganlar</option>
          </select>
          <select className="select" aria-label="Saralash" value={list.get("ordering")} onChange={(e) => list.set({ ordering: e.target.value })}>
            <option value="">Yangi qo‘shilgan</option>
            <option value="-orders">Ko‘p buyurtma</option>
            {showMoney && <option value="-spent">Ko‘p xarid</option>}
            <option value="-last_seen">Oxirgi faollik</option>
          </select>
        </div>
        {customers.isError ? (
          <div className="card-body"><ErrorBox error={customers.error} onRetry={() => customers.refetch()} /></div>
        ) : (
          <div className="table-wrap" style={{ opacity: customers.isPlaceholderData ? 0.6 : 1 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Mijoz</th>
                  <th>Telefon</th>
                  <th className="num">Buyurtmalar</th>
                  {showMoney && <th className="num">Xarid summasi</th>}
                  <th>Oxirgi faollik</th>
                  <th>Holat</th>
                </tr>
              </thead>
              <tbody>
                {customers.isPending && Array.from({ length: 6 }, (_, i) => <tr key={i}><td colSpan={6}><Skeleton height={34} /></td></tr>)}
                {customers.data?.results.length === 0 && <tr><td colSpan={6} className="empty-row">Mijoz topilmadi.</td></tr>}
                {customers.data?.results.map((c) => (
                  <tr key={c.id} className="clickable" onClick={() => navigate(`/customers/${c.id}`)}>
                    <td>
                      <div className="cell-main">
                        <span className="avatar">{c.photo_url ? <img src={c.photo_url} alt="" /> : initials(c.display_name)}</span>
                        <div>
                          <div style={{ fontWeight: 650 }}>{c.display_name}</div>
                          <div className="small muted">{c.username ? `@${c.username}` : `ID ${c.telegram_id}`}</div>
                        </div>
                      </div>
                    </td>
                    <td className="tabular nowrap">{c.phone ? phone(c.phone) : <span className="muted">—</span>}</td>
                    <td className="num">{c.orders_count}</td>
                    {showMoney && <td className="num">{money(c.total_spent)}</td>}
                    <td className="muted nowrap">{date(c.last_seen_at)}</td>
                    <td>{c.is_blocked ? <Badge tone="b-danger">Bloklangan</Badge> : <Badge tone="b-success">Faol</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {customers.data && <Pagination page={customers.data.page} pages={customers.data.pages} count={customers.data.count} onPage={(page) => list.set({ page })} />}
      </div>
    </div>
  );
}

export function CustomerDetailPage() {
  const { id = "" } = useParams();
  const customerId = Number(id);
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const customer = useQuery({ queryKey: ["customer", customerId], queryFn: () => api.customer(customerId) });
  const orders = useQuery({ queryKey: ["orders", { customer: customerId }], queryFn: () => api.orders({ customer: customerId }), enabled: can("orders.view") });

  const block = useMutation({
    mutationFn: (blocked: boolean) => api.setBlocked(customerId, blocked),
    onSuccess: (data) => {
      client.setQueryData(["customer", customerId], data);
      client.invalidateQueries({ queryKey: ["customers"] });
      toast.success(data.is_blocked ? "Mijoz bloklandi" : "Blok olib tashlandi");
    },
    onError: toast.error,
  });

  if (customer.isPending) return <Loader />;
  if (customer.isError) return <ErrorBox error={customer.error} onRetry={() => customer.refetch()} />;
  const c = customer.data;

  const toggleBlock = async () => {
    if (!c.is_blocked) {
      const ok = await confirm({
        title: "Mijozni bloklash",
        text: "Bloklangan mijoz do‘konga kira olmaydi va buyurtma bera olmaydi. Mavjud buyurtmalari saqlanadi.",
        confirmLabel: "Bloklash",
        danger: true,
      });
      if (!ok) return;
    }
    block.mutate(!c.is_blocked);
  };

  return (
    <div className="page">
      <PageHead
        back={<Link to="/customers" className="crumb"><Icon name="chevronLeft" size={16} /> Mijozlar</Link>}
        title={
          <span className="row" style={{ gap: 12 }}>
            <span className="avatar" style={{ width: 40, height: 40 }}>{c.photo_url ? <img src={c.photo_url} alt="" /> : initials(c.display_name)}</span>
            {c.display_name}
            {c.is_blocked && <Badge tone="b-danger">Bloklangan</Badge>}
          </span>
        }
        subtitle={`Birinchi tashrif: ${date(c.created_at)} · oxirgi faollik: ${date(c.last_seen_at)}`}
        actions={
          can("customers.manage") && (
            <Button variant={c.is_blocked ? "secondary" : "danger"} icon="ban" loading={block.isPending} onClick={toggleBlock}>
              {c.is_blocked ? "Blokdan chiqarish" : "Bloklash"}
            </Button>
          )
        }
      />
      <div className="split">
        <div className="card">
          <div className="card-head"><h2>Buyurtmalari</h2></div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Raqam</th><th>Holat</th><th className="num">Summa</th><th>Sana</th></tr></thead>
              <tbody>
                {orders.data?.results.length === 0 && <tr><td colSpan={4} className="empty-row">Buyurtma yo‘q.</td></tr>}
                {orders.data?.results.map((o) => (
                  <tr key={o.number} className="clickable" onClick={() => navigate(`/orders/${o.number}`)}>
                    <td className="strong tabular">{o.number}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td className="num">{money(o.total)}</td>
                    <td className="muted nowrap">{date(o.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {orders.data && orders.data.count > orders.data.results.length && (
            <div className="card-body">
              <Link className="btn btn-secondary btn-sm" to={`/orders?customer=${c.id}`}>Barcha {orders.data.count} ta buyurtma</Link>
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-head"><h2>Ma’lumotlar</h2></div>
          <div className="card-body">
            <dl className="kv">
              <dt>To‘liq ism</dt><dd>{c.full_name || "—"}</dd>
              <dt>Telegram</dt>
              <dd>{c.username ? <a href={`https://t.me/${c.username}`} target="_blank" rel="noreferrer noopener" style={{ color: "var(--brand)" }}>@{c.username}</a> : "—"}</dd>
              <dt>Telegram ID</dt><dd className="tabular">{c.telegram_id}</dd>
              <dt>Telefon</dt><dd className="tabular">{c.phone ? phone(c.phone) : "—"}</dd>
              <dt>Manzil</dt><dd>{c.default_address || "—"}</dd>
              <dt>Til</dt><dd>{c.language_code || "—"}</dd>
              <dt>Buyurtmalar</dt><dd>{c.orders_count} ta ({c.completed_count} yakunlangan)</dd>
              {can("analytics.view") && (<><dt>Xarid summasi</dt><dd>{money(c.total_spent)}</dd></>)}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
