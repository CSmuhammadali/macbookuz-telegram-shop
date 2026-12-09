import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { useAuth } from "../app/auth";
import { Badge, Button, ErrorBox, Loader, Modal, PageHead, Select, Switch, TextInput, useConfirm, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { date } from "../lib/format";
import type { Banner } from "../lib/types";

const THEMES = { DARK: "Qora", BRAND: "Qizil (brend)", LIGHT: "Oq" } as const;

export function BannersPage() {
  const client = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const manage = can("promotions.manage");
  const banners = useQuery({ queryKey: ["banners"], queryFn: api.banners });
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ["banners"] });

  const remove = async (banner: Banner) => {
    if (!(await confirm({ title: "Bannerni o‘chirish", text: banner.title, confirmLabel: "O‘chirish", danger: true }))) return;
    try {
      await api.deleteBanner(banner.id);
      refresh();
    } catch (error) {
      toast.error(error);
    }
  };

  if (banners.isPending) return <Loader />;
  if (banners.isError) return <ErrorBox error={banners.error} onRetry={() => banners.refetch()} />;

  return (
    <div className="page">
      <PageHead
        title="Bannerlar"
        subtitle="Bosh sahifadagi karusel. Tartib raqami kichigi birinchi chiqadi."
        actions={manage && <Button variant="primary" onClick={() => setEditing("new")}>+ Banner</Button>}
      />
      {banners.data.length === 0 && <div className="card card-pad muted">Banner yo‘q — bosh sahifada karusel ko‘rsatilmaydi.</div>}
      <div className="grid grid-3">
        {banners.data.map((b) => (
          <div key={b.id} className="card" style={{ overflow: "hidden" }}>
            <div
              style={{
                position: "relative",
                height: 150,
                padding: 16,
                color: b.theme === "LIGHT" ? "#171717" : "#fff",
                background: b.theme === "DARK" ? "linear-gradient(160deg,#1c1c1f,#0c0c0d)" : b.theme === "BRAND" ? "linear-gradient(155deg,#c8160e,#8f100a)" : "linear-gradient(160deg,#fff,#efede9)",
              }}
            >
              {b.image && <img src={b.image} alt="" style={{ position: "absolute", right: 8, bottom: 0, height: "85%", objectFit: "contain" }} />}
              <div style={{ position: "relative", maxWidth: "62%" }}>
                {b.eyebrow && <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", opacity: 0.8 }}>{b.eyebrow}</div>}
                <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1, marginTop: 4 }}>{b.title}</div>
                {b.subtitle && <div style={{ fontSize: 12, opacity: 0.75, marginTop: 4 }}>{b.subtitle}</div>}
              </div>
            </div>
            <div className="card-body stack" style={{ gap: 8 }}>
              <div className="row wrap" style={{ gap: 6 }}>
                {b.is_active ? <Badge tone="b-success">Faol</Badge> : <Badge tone="b-neutral">Nofaol</Badge>}
                {b.is_demo && <Badge tone="b-warning" plain>DEMO</Badge>}
                <Badge tone="b-neutral" plain>#{b.sort_order}</Badge>
              </div>
              <p className="small muted">
                Havola:{" "}
                {b.link_type === "PRODUCT" ? `mahsulot · ${b.product_name}` : b.link_type === "CATEGORY" ? `kategoriya · ${b.category_name}` : b.link_type === "URL" ? b.url : "yo‘q"}
              </p>
              {(b.starts_at || b.ends_at) && (
                <p className="small muted">{date(b.starts_at)} — {date(b.ends_at)}</p>
              )}
              {manage && (
                <div className="row">
                  <Button size="sm" icon="edit" onClick={() => setEditing(b)}>Tahrirlash</Button>
                  <Button size="sm" variant="ghost" icon="trash" aria-label="O‘chirish" onClick={() => remove(b)} />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {editing && <BannerModal banner={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
    </div>
  );
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function BannerModal({ banner, onClose, onSaved }: { banner: Banner | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories });
  const products = useQuery({ queryKey: ["products", { page_size: 100, ordering: "name" }], queryFn: () => api.products({ page_size: 100, ordering: "name" }) });
  const [form, setForm] = useState({
    eyebrow: banner?.eyebrow ?? "", eyebrow_ru: banner?.eyebrow_ru ?? "",
    title: banner?.title ?? "", title_ru: banner?.title_ru ?? "",
    subtitle: banner?.subtitle ?? "", subtitle_ru: banner?.subtitle_ru ?? "",
    cta_label: banner?.cta_label ?? "", cta_label_ru: banner?.cta_label_ru ?? "",
    theme: banner?.theme ?? "DARK",
    link_type: banner?.link_type ?? "NONE",
    product: banner?.product ?? null as number | null,
    category: banner?.category ?? null as number | null,
    url: banner?.url ?? "",
    is_active: banner?.is_active ?? true,
    sort_order: banner?.sort_order ?? 0,
    starts_at: toLocalInput(banner?.starts_at ?? null),
    ends_at: toLocalInput(banner?.ends_at ?? null),
  });
  const [image, setImage] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    setSaving(true);
    const payload: Partial<Banner> = {
      ...form,
      product: form.link_type === "PRODUCT" ? form.product : null,
      category: form.link_type === "CATEGORY" ? form.category : null,
      url: form.link_type === "URL" ? form.url.trim() : "",
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
    };
    try {
      const saved = banner ? await api.updateBanner(banner.id, payload) : await api.createBanner(payload);
      if (image) await api.uploadBannerImage(saved.id, image);
      toast.success("Banner saqlandi");
      onSaved();
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open wide onClose={onClose} title={banner ? "Bannerni tahrirlash" : "Yangi banner"} footer={<><Button onClick={onClose}>Bekor qilish</Button><Button variant="primary" loading={saving} onClick={save}>Saqlash</Button></>}>
      <div className="form-grid">
        <TextInput label="Kichik sarlavha" value={form.eyebrow} maxLength={60} onChange={(e) => set({ eyebrow: e.target.value })} />
        <TextInput label={<>Kichik sarlavha <span className="lang-tag">RU</span></>} value={form.eyebrow_ru} maxLength={60} onChange={(e) => set({ eyebrow_ru: e.target.value })} />
        <TextInput label="Sarlavha" value={form.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} error={errors.title} />
        <TextInput label={<>Sarlavha <span className="lang-tag">RU</span></>} value={form.title_ru} maxLength={120} onChange={(e) => set({ title_ru: e.target.value })} />
        <TextInput label="Matn" value={form.subtitle} maxLength={200} onChange={(e) => set({ subtitle: e.target.value })} />
        <TextInput label={<>Matn <span className="lang-tag">RU</span></>} value={form.subtitle_ru} maxLength={200} onChange={(e) => set({ subtitle_ru: e.target.value })} />
        <TextInput label="Tugma matni" value={form.cta_label} maxLength={40} onChange={(e) => set({ cta_label: e.target.value })} />
        <TextInput label={<>Tugma matni <span className="lang-tag">RU</span></>} value={form.cta_label_ru} maxLength={40} onChange={(e) => set({ cta_label_ru: e.target.value })} />
        <Select label="Fon" value={form.theme} onChange={(e) => set({ theme: e.target.value as Banner["theme"] })}>
          {Object.entries(THEMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select label="Bosilganda ochiladi" value={form.link_type} onChange={(e) => set({ link_type: e.target.value as Banner["link_type"] })}>
          <option value="NONE">Hech narsa</option>
          <option value="PRODUCT">Mahsulot</option>
          <option value="CATEGORY">Kategoriya</option>
          <option value="URL">Tashqi havola</option>
        </Select>
        {form.link_type === "PRODUCT" && (
          <Select className="full" label="Mahsulot" value={form.product ?? ""} error={errors.product} onChange={(e) => set({ product: e.target.value ? Number(e.target.value) : null })}>
            <option value="">— tanlang —</option>
            {products.data?.results.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        )}
        {form.link_type === "CATEGORY" && (
          <Select className="full" label="Kategoriya" value={form.category ?? ""} error={errors.category} onChange={(e) => set({ category: e.target.value ? Number(e.target.value) : null })}>
            <option value="">— tanlang —</option>
            {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
        {form.link_type === "URL" && (
          <TextInput className="full" label="Havola" placeholder="https://" value={form.url} error={errors.url} onChange={(e) => set({ url: e.target.value })} />
        )}
        <TextInput label="Boshlanishi (ixtiyoriy)" type="datetime-local" value={form.starts_at} onChange={(e) => set({ starts_at: e.target.value })} />
        <TextInput label="Tugashi (ixtiyoriy)" type="datetime-local" value={form.ends_at} error={errors.ends_at} onChange={(e) => set({ ends_at: e.target.value })} />
        <TextInput label="Tartib" type="number" value={form.sort_order} onChange={(e) => set({ sort_order: Number(e.target.value) || 0 })} />
        <div style={{ alignSelf: "end" }}><Switch label="Faol" checked={form.is_active} onChange={(is_active) => set({ is_active })} /></div>
        <div className="full row">
          {(image || banner?.image) && <img className="thumb thumb-lg" src={image ? URL.createObjectURL(image) : banner!.image!} alt="" />}
          <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
          <Button size="sm" icon="upload" onClick={() => file.current?.click()}>Rasm tanlash</Button>
          <span className="field-hint">Shaffof fonli PNG/WEBP eng yaxshi ko‘rinadi.</span>
        </div>
      </div>
    </Modal>
  );
}
