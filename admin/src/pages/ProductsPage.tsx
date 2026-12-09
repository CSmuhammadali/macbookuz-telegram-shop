import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { useAuth } from "../app/auth";
import { Badge, ErrorBox, PageHead, Pagination, SearchInput, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { date, money } from "../lib/format";
import { useListParams, useSearchParam } from "../lib/hooks";

export function ProductsPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const list = useListParams();
  const [search, setSearch] = useSearchParam(list);
  const params = {
    page: list.page,
    search: list.get("search"),
    category: list.get("category"),
    status: list.get("status"),
    stock: list.get("stock"),
    demo: list.get("demo"),
    ordering: list.get("ordering"),
  };
  const products = useQuery({ queryKey: ["products", params], queryFn: () => api.products(params), placeholderData: keepPreviousData });
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories });

  return (
    <div className="page">
      <PageHead
        title="Mahsulotlar"
        subtitle="Narx, zaxira va konfiguratsiyalar har bir variant uchun alohida boshqariladi."
        actions={can("catalog.manage") && <Link to="/products/new" className="btn btn-primary">+ Yangi mahsulot</Link>}
      />
      <div className="card">
        <div className="toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Nom, slug yoki SKU" />
          <select className="select" aria-label="Kategoriya" value={list.get("category")} onChange={(e) => list.set({ category: e.target.value })}>
            <option value="">Barcha kategoriyalar</option>
            {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="select" aria-label="Holat" value={list.get("status")} onChange={(e) => list.set({ status: e.target.value })}>
            <option value="">Barcha holatlar</option>
            <option value="active">Faol</option>
            <option value="inactive">Nofaol</option>
          </select>
          <select className="select" aria-label="Zaxira" value={list.get("stock")} onChange={(e) => list.set({ stock: e.target.value })}>
            <option value="">Har qanday zaxira</option>
            <option value="low">Kam qolgan</option>
            <option value="out">Tugagan</option>
          </select>
          <select className="select" aria-label="Saralash" value={list.get("ordering")} onChange={(e) => list.set({ ordering: e.target.value })}>
            <option value="">Oxirgi o‘zgargan</option>
            <option value="name">Nomi bo‘yicha</option>
            <option value="price">Arzonroq</option>
            <option value="-price">Qimmatroq</option>
            <option value="stock">Zaxira kam</option>
            <option value="-sold">Ko‘p sotilgan</option>
          </select>
          <label className="check">
            <input type="checkbox" checked={list.get("demo") === "1"} onChange={(e) => list.set({ demo: e.target.checked ? "1" : "" })} />
            Faqat demo
          </label>
        </div>
        {products.isError ? (
          <div className="card-body"><ErrorBox error={products.error} onRetry={() => products.refetch()} /></div>
        ) : (
          <div className="table-wrap" style={{ opacity: products.isPlaceholderData ? 0.6 : 1 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Mahsulot</th>
                  <th>Kategoriya</th>
                  <th className="num">Narx</th>
                  <th className="num">Variant</th>
                  <th className="num">Zaxira</th>
                  <th className="num">Sotilgan</th>
                  <th>Holat</th>
                  <th>O‘zgargan</th>
                </tr>
              </thead>
              <tbody>
                {products.isPending &&
                  Array.from({ length: 6 }, (_, i) => (
                    <tr key={i}><td colSpan={8}><Skeleton height={36} /></td></tr>
                  ))}
                {products.data?.results.length === 0 && (
                  <tr><td colSpan={8} className="empty-row">Mahsulot topilmadi.</td></tr>
                )}
                {products.data?.results.map((p) => (
                  <tr key={p.id} className="clickable" onClick={() => navigate(`/products/${p.id}`)}>
                    <td>
                      <div className="cell-main">
                        {p.image ? <img className="thumb" src={p.image} alt="" /> : <span className="thumb" />}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 650 }}>{p.name}</div>
                          <div className="row small" style={{ gap: 6, marginTop: 2 }}>
                            {p.is_demo && <Badge tone="b-warning" plain>DEMO</Badge>}
                            {p.is_featured && <Badge tone="b-neutral" plain>Tavsiya</Badge>}
                            {p.is_new && <Badge tone="b-neutral" plain>Yangi</Badge>}
                            {p.is_hit && <Badge tone="b-neutral" plain>Xit</Badge>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{p.category_name}</td>
                    <td className="num">
                      {p.price_min === null ? "—" : p.price_min === p.price_max ? money(p.price_min) : `${money(p.price_min)}dan`}
                    </td>
                    <td className="num">{p.variants_count}</td>
                    <td className="num">
                      <span style={{ color: p.stock_total <= 0 ? "var(--danger)" : undefined, fontWeight: 600 }}>{p.stock_total}</span>
                    </td>
                    <td className="num">{p.sold}</td>
                    <td>{p.is_active ? <Badge tone="b-success">Faol</Badge> : <Badge tone="b-neutral">Nofaol</Badge>}</td>
                    <td className="muted nowrap">{date(p.updated_at, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {products.data && <Pagination page={products.data.page} pages={products.data.pages} count={products.data.count} onPage={(page) => list.set({ page })} />}
      </div>
    </div>
  );
}
