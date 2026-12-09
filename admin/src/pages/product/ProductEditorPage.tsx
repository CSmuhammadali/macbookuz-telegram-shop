import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { useAuth } from "../../app/auth";
import { Icon } from "../../components/Icon";
import { Badge, Button, ErrorBox, Loader, PageHead, Select, Switch, TextArea, TextInput, useConfirm, useToast } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import type { Product, ProductInput } from "../../lib/types";
import { ImagesCard } from "./ImagesCard";
import { SpecsEditor } from "./SpecsEditor";
import { VariantsCard } from "./VariantsCard";

const EMPTY: ProductInput = {
  category: 0,
  name: "",
  name_ru: "",
  slug: "",
  subtitle: "",
  subtitle_ru: "",
  description: "",
  description_ru: "",
  specs: [],
  is_active: true,
  is_featured: false,
  is_new: false,
  is_hit: false,
  sort_order: 0,
};

function toInput(product: Product): ProductInput {
  const { category, name, name_ru, slug, subtitle, subtitle_ru, description, description_ru, specs, is_active, is_featured, is_new, is_hit, sort_order } = product;
  return { category, name, name_ru, slug, subtitle, subtitle_ru, description, description_ru, specs, is_active, is_featured, is_new, is_hit, sort_order };
}

export function ProductEditorPage() {
  const { id } = useParams();
  const isNew = id === "new";
  const productId = Number(id);
  const product = useQuery({ queryKey: ["product", productId], queryFn: () => api.product(productId), enabled: !isNew });
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories });
  const attributes = useQuery({ queryKey: ["attributes"], queryFn: api.attributes });

  if ((!isNew && product.isPending) || categories.isPending || attributes.isPending) return <Loader />;
  if (product.isError) return <ErrorBox error={product.error} onRetry={() => product.refetch()} />;
  if (categories.isError || attributes.isError) return <ErrorBox error={categories.error ?? attributes.error} />;
  return (
    <Editor
      key={isNew ? "new" : productId}
      product={isNew ? null : product.data!}
      categories={categories.data}
      attributes={attributes.data}
      reload={() => product.refetch()}
    />
  );
}

function Editor({ product, categories, attributes, reload }: {
  product: Product | null;
  categories: import("../../lib/types").Category[];
  attributes: import("../../lib/types").Attribute[];
  reload: () => void;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const manage = can("catalog.manage");
  const [form, setForm] = useState<ProductInput>(() => (product ? toInput(product) : { ...EMPTY, category: categories[0]?.id ?? 0 }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lang, setLang] = useState<"uz" | "ru">("uz");
  const dirty = product ? JSON.stringify(toInput(product)) !== JSON.stringify(form) : form.name.trim() !== "";

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof ProductInput>(key: K, value: ProductInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const save = useMutation({
    mutationFn: () => {
      const payload = { ...form, name: form.name.trim(), slug: form.slug.trim() };
      return product ? api.updateProduct(product.id, payload) : api.createProduct(payload);
    },
    onSuccess: (saved) => {
      client.setQueryData(["product", saved.id], saved);
      client.invalidateQueries({ queryKey: ["products"] });
      setForm(toInput(saved));
      toast.success(product ? "Saqlandi" : "Mahsulot yaratildi. Endi variant va rasmlarni qo‘shing.");
      if (!product) navigate(`/products/${saved.id}`, { replace: true });
    },
    onError: (error) => {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(error);
    },
  });

  const remove = async () => {
    if (!product) return;
    const ok = await confirm({
      title: "Mahsulotni o‘chirish",
      text: "Mahsulot, uning variantlari, rasmlari va ombor tarixi o‘chiriladi. Avvalgi buyurtmalar saqlanib qoladi. Vaqtincha yashirish uchun «Faol»ni o‘chirish kifoya.",
      confirmLabel: "Butunlay o‘chirish",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteProduct(product.id);
      client.invalidateQueries({ queryKey: ["products"] });
      toast.success("Mahsulot o‘chirildi");
      navigate("/products", { replace: true });
    } catch (error) {
      toast.error(error);
    }
  };

  const refresh = () => {
    reload();
    client.invalidateQueries({ queryKey: ["products"] });
  };

  const ru = lang === "ru";

  return (
    <div className="page">
      <PageHead
        back={
          <Link to="/products" className="crumb">
            <Icon name="chevronLeft" size={16} /> Mahsulotlar
          </Link>
        }
        title={
          <span className="row" style={{ gap: 10 }}>
            {product ? product.name : "Yangi mahsulot"}
            {product?.is_demo && <Badge tone="b-warning" plain>DEMO</Badge>}
          </span>
        }
        subtitle={product ? `/${product.slug}` : "Avval asosiy ma’lumotni saqlang, keyin variant va rasmlar qo‘shiladi."}
        actions={
          manage && (
            <>
              {product && (
                <Button variant="ghost" icon="trash" onClick={remove}>
                  O‘chirish
                </Button>
              )}
              <Button variant="primary" loading={save.isPending} disabled={!dirty && !!product} onClick={() => save.mutate()}>
                {product ? "Saqlash" : "Yaratish"}
              </Button>
            </>
          )
        }
      />

      {product?.is_demo && (
        <div className="notice warning" style={{ marginBottom: 16 }}>
          <Icon name="info" size={16} />
          Bu demo mahsulot: narx va zaxira haqiqiy emas. Haqiqiy katalogni to‘ldirgach, demo ma’lumotlar `purge_demo` buyrug‘i bilan o‘chiriladi.
        </div>
      )}

      <div className="split">
        <fieldset disabled={!manage} className="stack" style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <div className="card">
            <div className="card-head">
              <h2>Asosiy ma’lumot</h2>
              <div className="row" role="tablist" aria-label="Til">
                <button type="button" role="tab" aria-selected={!ru} className={`chip ${!ru ? "active" : ""}`} onClick={() => setLang("uz")}>
                  O‘zbekcha
                </button>
                <button type="button" role="tab" aria-selected={ru} className={`chip ${ru ? "active" : ""}`} onClick={() => setLang("ru")}>
                  Русский
                </button>
              </div>
            </div>
            <div className="card-body form-grid">
              {ru ? (
                <>
                  <TextInput className="full" label={<>Nomi <span className="lang-tag">RU</span></>} value={form.name_ru} maxLength={200} onChange={(e) => set("name_ru", e.target.value)} hint="Bo‘sh bo‘lsa o‘zbekcha nom ko‘rsatiladi." />
                  <TextInput className="full" label={<>Qisqa tavsif <span className="lang-tag">RU</span></>} value={form.subtitle_ru} maxLength={200} onChange={(e) => set("subtitle_ru", e.target.value)} />
                  <TextArea className="full" rows={6} label={<>Tavsif <span className="lang-tag">RU</span></>} value={form.description_ru} onChange={(e) => set("description_ru", e.target.value)} />
                </>
              ) : (
                <>
                  <TextInput className="full" label="Nomi" value={form.name} maxLength={200} onChange={(e) => set("name", e.target.value)} error={errors.name} placeholder='Masalan, MacBook Pro 14" (M4)' />
                  <TextInput className="full" label="Qisqa tavsif" value={form.subtitle} maxLength={200} onChange={(e) => set("subtitle", e.target.value)} error={errors.subtitle} />
                  <TextArea className="full" rows={6} label="Tavsif" value={form.description} onChange={(e) => set("description", e.target.value)} error={errors.description} />
                </>
              )}
              <Select label="Kategoriya" value={form.category} onChange={(e) => set("category", Number(e.target.value))} error={errors.category}>
                {categories.length === 0 && <option value={0}>Avval kategoriya yarating</option>}
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.is_active ? "" : " (nofaol)"}</option>
                ))}
              </Select>
              <TextInput label="Slug (havola)" value={form.slug} onChange={(e) => set("slug", e.target.value)} error={errors.slug} hint="Bo‘sh qoldirilsa nomdan yaratiladi." />
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h2>Texnik xususiyatlar</h2>
                <p>Mahsulot sahifasidagi «Xususiyatlar» jadvali.</p>
              </div>
            </div>
            <div className="card-body">
              <SpecsEditor value={form.specs} onChange={(specs) => set("specs", specs)} disabled={!manage} />
              {errors.specs && <p className="field-error">{errors.specs}</p>}
            </div>
          </div>
        </fieldset>

        <div className="stack">
          <div className="card">
            <div className="card-head"><h2>Ko‘rinish</h2></div>
            <div className="card-body">
              <Switch label="Faol" hint="O‘chirilsa do‘konda ko‘rinmaydi." checked={form.is_active} disabled={!manage} onChange={(v) => set("is_active", v)} />
              <Switch label="Tavsiya etamiz" hint="Bosh sahifadagi «Tavsiya» bo‘limi." checked={form.is_featured} disabled={!manage} onChange={(v) => set("is_featured", v)} />
              <Switch label="Yangi" hint="«Yangi» belgisi." checked={form.is_new} disabled={!manage} onChange={(v) => set("is_new", v)} />
              <Switch label="Xit" hint="«Xit» belgisi va ommabop ro‘yxatda yuqorida." checked={form.is_hit} disabled={!manage} onChange={(v) => set("is_hit", v)} />
              <div className="divider" style={{ margin: "10px 0" }} />
              <TextInput label="Tartib raqami" type="number" value={form.sort_order} disabled={!manage} onChange={(e) => set("sort_order", Number(e.target.value) || 0)} hint="Kichik raqam — ro‘yxatda yuqoriroq." />
            </div>
          </div>
          {product && (
            <a href={`/product/${product.slug}`} target="_blank" rel="noreferrer" className="btn btn-secondary" style={{ alignSelf: "stretch" }}>
              <Icon name="external" size={16} /> Do‘konda ko‘rish
            </a>
          )}
        </div>
      </div>

      {product && (
        <div className="stack" style={{ marginTop: 16 }}>
          <VariantsCard product={product} attributes={attributes} onChanged={refresh} />
          <ImagesCard product={product} attributes={attributes} onChanged={refresh} />
        </div>
      )}
    </div>
  );
}
