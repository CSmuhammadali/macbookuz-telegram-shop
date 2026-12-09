import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ErrorBox, PageHead, Pagination, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { date } from "../lib/format";
import { useListParams } from "../lib/hooks";

const ACTIONS: Record<string, string> = {
  "": "Barcha amallar",
  "auth.": "Kirish / chiqish",
  "order.": "Buyurtmalar",
  "product.": "Mahsulotlar",
  "variant.": "Variantlar va narxlar",
  "inventory.": "Ombor",
  "category.": "Kategoriyalar",
  "attribute.": "Xususiyatlar",
  "banner.": "Bannerlar",
  "customer.": "Mijozlar",
  "staff.": "Xodimlar",
  "settings.": "Sozlamalar",
};

const ACTION_LABELS: Record<string, string> = {
  "auth.login": "Tizimga kirdi",
  "auth.login_failed": "Kirish rad etildi",
  "auth.logout": "Tizimdan chiqdi",
  "auth.password_changed": "Parolni o‘zgartirdi",
  "order.status_changed": "Buyurtma holati",
  "order.note_added": "Buyurtmaga izoh",
  "product.created": "Mahsulot yaratildi",
  "product.updated": "Mahsulot o‘zgartirildi",
  "product.deleted": "Mahsulot o‘chirildi",
  "product.images_added": "Rasm yuklandi",
  "product.image_deleted": "Rasm o‘chirildi",
  "variant.created": "Variant qo‘shildi",
  "variant.updated": "Variant o‘zgartirildi",
  "variant.price_changed": "Narx o‘zgardi",
  "variant.deleted": "Variant o‘chirildi",
  "inventory.adjusted": "Zaxira o‘zgardi",
  "category.created": "Kategoriya yaratildi",
  "category.updated": "Kategoriya o‘zgartirildi",
  "category.deleted": "Kategoriya o‘chirildi",
  "category.reordered": "Kategoriyalar tartibi",
  "category.image_updated": "Kategoriya rasmi",
  "attribute.created": "Xususiyat yaratildi",
  "attribute.updated": "Xususiyat o‘zgartirildi",
  "attribute.deleted": "Xususiyat o‘chirildi",
  "banner.created": "Banner yaratildi",
  "banner.updated": "Banner o‘zgartirildi",
  "banner.deleted": "Banner o‘chirildi",
  "banner.image_updated": "Banner rasmi",
  "customer.blocked": "Mijoz bloklandi",
  "customer.unblocked": "Mijoz blokdan chiqarildi",
  "staff.created": "Xodim qo‘shildi",
  "staff.updated": "Xodim o‘zgartirildi",
  "settings.updated": "Sozlamalar o‘zgardi",
};

function formatChange(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "ha" : "yo‘q";
  return String(value);
}

export function AuditPage() {
  const list = useListParams();
  const params = { page: list.page, action: list.get("action") };
  const logs = useQuery({ queryKey: ["audit", params], queryFn: () => api.audit(params), placeholderData: keepPreviousData });

  return (
    <div className="page">
      <PageHead title="Audit jurnali" subtitle="Panel orqali qilingan barcha muhim amallar. Yozuvlarni o‘zgartirib yoki o‘chirib bo‘lmaydi." />
      <div className="card">
        <div className="toolbar">
          <select className="select" aria-label="Amal turi" value={list.get("action")} onChange={(e) => list.set({ action: e.target.value })}>
            {Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {logs.isError ? (
          <div className="card-body"><ErrorBox error={logs.error} onRetry={() => logs.refetch()} /></div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Vaqt</th><th>Xodim</th><th>Amal</th><th>Obyekt</th><th>O‘zgarishlar</th><th>IP</th></tr></thead>
              <tbody>
                {logs.isPending && Array.from({ length: 8 }, (_, i) => <tr key={i}><td colSpan={6}><Skeleton height={18} /></td></tr>)}
                {logs.data?.results.length === 0 && <tr><td colSpan={6} className="empty-row">Yozuv yo‘q.</td></tr>}
                {logs.data?.results.map((log) => (
                  <tr key={log.id}>
                    <td className="muted nowrap">{date(log.created_at)}</td>
                    <td>{log.actor_name || "—"}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{ACTION_LABELS[log.action] ?? log.action}</div>
                      <code className="small muted">{log.action}</code>
                    </td>
                    <td>{log.summary}</td>
                    <td className="small">
                      {log.changes && Object.keys(log.changes).length > 0
                        ? Object.entries(log.changes).map(([field, [before, after]]) => (
                            <div key={field}>
                              <span className="muted">{field}:</span> {formatChange(before)} → <b>{formatChange(after)}</b>
                            </div>
                          ))
                        : <span className="muted">—</span>}
                    </td>
                    <td className="small muted tabular">{log.ip_address ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {logs.data && <Pagination page={logs.data.page} pages={logs.data.pages} count={logs.data.count} onPage={(page) => list.set({ page })} />}
      </div>
    </div>
  );
}
