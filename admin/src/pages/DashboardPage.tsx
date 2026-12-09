import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { BarChart, DataTable, type BarDatum } from "../components/BarChart";
import { Icon } from "../components/Icon";
import { Button, ErrorBox, PageHead, Skeleton, StatusBadge } from "../components/ui";
import { api } from "../lib/api";
import { compactMoney, date, formatNumber, money, shortDate } from "../lib/format";
import { STATUS_LABELS } from "../lib/labels";
import type { OrderStatus, Overview } from "../lib/types";

const RANGES = [7, 30, 90] as const;

export function DashboardPage() {
  const [days, setDays] = useState<number>(30);
  const overview = useQuery({ queryKey: ["overview", days], queryFn: () => api.overview(days), refetchInterval: 120_000 });

  return (
    <div className="page">
      <PageHead
        title="Bosh sahifa"
        subtitle="Barcha raqamlar bazadagi haqiqiy buyurtmalardan hisoblanadi."
        actions={
          <div className="row" role="radiogroup" aria-label="Davr">
            {RANGES.map((range) => (
              <button
                key={range}
                type="button"
                role="radio"
                aria-checked={days === range}
                className={`chip ${days === range ? "active" : ""}`}
                onClick={() => setDays(range)}
              >
                {range} kun
              </button>
            ))}
          </div>
        }
      />
      {overview.isPending ? (
        <DashboardSkeleton />
      ) : overview.isError ? (
        <ErrorBox error={overview.error} onRetry={() => overview.refetch()} />
      ) : (
        <DashboardBody data={overview.data} />
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

const LOW_STOCK_PREVIEW = 5;

function ChartCard({ title, subtitle, data, format, axisFormat, valueLabel, color, integer }: {
  title: string;
  subtitle: string;
  data: BarDatum[];
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  valueLabel: string;
  color?: string;
  integer?: boolean;
}) {
  const [asTable, setAsTable] = useState(false);
  const empty = data.every((d) => d.value === 0);
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setAsTable((v) => !v)}>
          {asTable ? "Grafik" : "Jadval"}
        </Button>
      </div>
      <div className="card-body">
        {empty ? (
          <p className="muted" style={{ padding: "60px 0", textAlign: "center" }}>
            Bu davrda ma’lumot yo‘q.
          </p>
        ) : asTable ? (
          <DataTable data={data} format={format} valueLabel={valueLabel} />
        ) : (
          <BarChart data={data} format={format} axisFormat={axisFormat} title={title} color={color} integer={integer} />
        )}
      </div>
    </div>
  );
}

function DashboardBody({ data }: { data: Overview }) {
  const navigate = useNavigate();
  const t = data.totals;
  const orderSeries: BarDatum[] = data.series.map((p) => ({ key: p.date, label: shortDate(p.date), value: p.orders }));
  const revenueSeries: BarDatum[] = data.series.map((p) => ({ key: p.date, label: shortDate(p.date), value: p.revenue ?? 0 }));
  const statusTotal = Object.values(data.status_breakdown).reduce((a, b) => a + b, 0);

  return (
    <div className="stack">
      <div className="grid grid-4">
        <Stat label="Bugungi buyurtmalar" value={formatNumber(t.orders_today)} sub={`${data.days} kunda: ${formatNumber(t.orders_period)}`} />
        <Stat label="Yangi (ko‘rilmagan)" value={formatNumber(t.new_count)} sub={`Jarayonda jami: ${formatNumber(t.pending_count)}`} />
        {data.show_money ? (
          <>
            <Stat label={`Tushum · ${data.days} kun`} value={money(t.revenue_period)} sub="Faqat yakunlangan buyurtmalar" />
            <Stat
              label="O‘rtacha chek"
              value={t.average_order_value ? money(t.average_order_value) : "—"}
              sub={`Jarayondagi summa: ${money(t.pipeline_value)}`}
            />
          </>
        ) : (
          <>
            <Stat label="Yakunlangan" value={formatNumber(t.completed_count)} sub="Barcha vaqt" />
            <Stat label="Bekor qilingan" value={formatNumber(t.cancelled_count)} sub="Barcha vaqt" />
          </>
        )}
      </div>

      <div className={`grid ${data.show_money ? "grid-2" : ""}`}>
        <ChartCard
          title="Buyurtmalar soni"
          subtitle="Kunlar bo‘yicha, bekor qilinganlarsiz"
          data={orderSeries}
          format={(v) => `${formatNumber(v)} ta`}
          axisFormat={(v) => formatNumber(v)}
          valueLabel="Buyurtmalar"
          integer
        />
        {data.show_money && (
          <ChartCard
            title="Tushum"
            subtitle="Yakunlangan kuni bo‘yicha"
            data={revenueSeries}
            format={money}
            axisFormat={compactMoney}
            valueLabel="Tushum"
            color="#3a3a3a"
          />
        )}
      </div>

      <div className="grid grid-3">
        <div className="card">
          <div className="card-head">
            <h2>Holatlar bo‘yicha</h2>
            <span className="muted tabular">{formatNumber(statusTotal)} ta</span>
          </div>
          <div className="card-body stack" style={{ gap: 12 }}>
            {(Object.keys(data.status_breakdown) as OrderStatus[]).map((status) => {
              const n = data.status_breakdown[status];
              const share = statusTotal ? (n / statusTotal) * 100 : 0;
              return (
                <Link key={status} to={`/orders?status=${status}`} style={{ display: "block" }}>
                  <div className="row between small">
                    <span style={{ fontWeight: 600 }}>{STATUS_LABELS[status]}</span>
                    <span className="tabular muted">{formatNumber(n)}</span>
                  </div>
                  <div style={{ height: 6, marginTop: 6, borderRadius: 3, background: "var(--surface-2)" }}>
                    <div style={{ width: `${share}%`, height: "100%", borderRadius: 3, background: "#6b6b6b", transition: "width 400ms" }} />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h2>Ombor</h2>
              <p>
                {formatNumber(data.inventory.units_in_stock)} dona · {formatNumber(data.inventory.products_in_stock)} /{" "}
                {formatNumber(data.inventory.products_active)} mahsulot mavjud
              </p>
            </div>
          </div>
          <div className="card-body">
            {data.inventory.out_of_stock_variants > 0 && (
              <Link to="/products?stock=out" className="notice danger" style={{ marginBottom: 12 }}>
                <Icon name="alert" size={16} />
                {data.inventory.out_of_stock_variants} ta konfiguratsiya tugagan
              </Link>
            )}
            {data.low_stock.length === 0 ? (
              <p className="muted">Kam qolgan mahsulot yo‘q.</p>
            ) : (
              <ul className="stack" style={{ gap: 10 }}>
                {data.low_stock.slice(0, LOW_STOCK_PREVIEW).map((row) => (
                  <li key={row.variant_id}>
                    <Link to={`/products/${row.product_id}`} className="row between">
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontWeight: 600 }}>{row.product_name}</span>
                        <span className="small muted">{row.label || row.sku}</span>
                      </span>
                      <span className="badge b-warning tabular">{row.quantity} dona</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {data.low_stock.length > LOW_STOCK_PREVIEW && (
              <Link to="/products?stock=low" className="btn btn-secondary btn-sm" style={{ marginTop: 14 }}>
                Yana {data.low_stock.length - LOW_STOCK_PREVIEW} ta kam qolgan
              </Link>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h2>Eng ko‘p sotilgan</h2>
              <p>{data.days} kun, bekor qilinganlarsiz</p>
            </div>
          </div>
          <div className="card-body">
            {data.best_sellers.length === 0 ? (
              <p className="muted">Bu davrda sotuv yo‘q.</p>
            ) : (
              <ol className="stack" style={{ gap: 10 }}>
                {data.best_sellers.map((row, i) => (
                  <li key={`${row.product_id}-${i}`} className="row between">
                    <span className="row" style={{ minWidth: 0 }}>
                      <span className="muted tabular" style={{ width: 18 }}>{i + 1}</span>
                      <span style={{ fontWeight: 600 }}>{row.product_name}</span>
                    </span>
                    <span className="small tabular nowrap">
                      {row.units} dona{row.revenue !== null && <span className="muted"> · {compactMoney(row.revenue)}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>So‘nggi buyurtmalar</h2>
          <Link to="/orders" className="btn btn-ghost btn-sm">Barchasi</Link>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Raqam</th>
                <th>Mijoz</th>
                <th>Holat</th>
                <th className="num">Summa</th>
                <th>Sana</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_orders.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty-row">Hali buyurtmalar yo‘q.</td>
                </tr>
              )}
              {data.recent_orders.map((order) => (
                <tr key={order.number} className="clickable" onClick={() => navigate(`/orders/${order.number}`)}>
                  <td className="strong tabular">{order.number}</td>
                  <td>{order.customer_name}</td>
                  <td><StatusBadge status={order.status} /></td>
                  <td className="num">{money(order.total)}</td>
                  <td className="muted nowrap">{date(order.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="stack">
      <div className="grid grid-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card stat stack" style={{ gap: 10 }}>
            <Skeleton width="50%" height={12} />
            <Skeleton width="70%" height={26} />
          </div>
        ))}
      </div>
      <div className="card card-pad"><Skeleton height={240} /></div>
    </div>
  );
}
