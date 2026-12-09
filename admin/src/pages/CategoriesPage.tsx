import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { useAuth } from "../app/auth";
import { Badge, Button, ErrorBox, Loader, Modal, PageHead, Switch, TextArea, TextInput, useConfirm, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import type { Category } from "../lib/types";

export function CategoriesPage() {
  const client = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const manage = can("catalog.manage");
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories });
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ["categories"] });

  const move = async (index: number, delta: number) => {
    const list = [...(categories.data ?? [])];
    const [item] = list.splice(index, 1);
    list.splice(index + delta, 0, item!);
    client.setQueryData(["categories"], list);
    try {
      await api.reorderCategories(list.map((c) => c.id));
    } catch (error) {
      toast.error(error);
    }
    refresh();
  };

  const remove = async (category: Category) => {
    const ok = await confirm({ title: `«${category.name}» o‘chirilsinmi?`, text: "Faqat bo‘sh kategoriyani o‘chirish mumkin.", confirmLabel: "O‘chirish", danger: true });
    if (!ok) return;
    try {
      await api.deleteCategory(category.id);
      toast.success("Kategoriya o‘chirildi");
      refresh();
    } catch (error) {
      toast.error(error);
    }
  };

  if (categories.isPending) return <Loader />;
  if (categories.isError) return <ErrorBox error={categories.error} onRetry={() => categories.refetch()} />;

  return (
    <div className="page">
      <PageHead
        title="Kategoriyalar"
        subtitle="Do‘kondagi tartib shu ro‘yxat tartibi bilan bir xil."
        actions={manage && <Button variant="primary" onClick={() => setEditing("new")}>+ Kategoriya</Button>}
      />
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 80 }}>Tartib</th>
                <th>Kategoriya</th>
                <th>Slug</th>
                <th className="num">Mahsulot</th>
                <th>Holat</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {categories.data.length === 0 && (
                <tr><td colSpan={6} className="empty-row">Kategoriya yo‘q. Birinchisini yarating.</td></tr>
              )}
              {categories.data.map((c, i) => (
                <tr key={c.id}>
                  <td>
                    <div className="row" style={{ gap: 2 }}>
                      <Button size="sm" variant="ghost" icon="arrowUp" aria-label="Yuqoriga" disabled={!manage || i === 0} onClick={() => move(i, -1)} />
                      <Button size="sm" variant="ghost" icon="arrowDown" aria-label="Pastga" disabled={!manage || i === categories.data.length - 1} onClick={() => move(i, 1)} />
                    </div>
                  </td>
                  <td>
                    <div className="cell-main">
                      {c.image ? <img className="thumb" src={c.image} alt="" /> : <span className="thumb" />}
                      <div>
                        <div style={{ fontWeight: 650 }}>{c.name}</div>
                        {c.name_ru && <div className="small muted">{c.name_ru}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="small muted">{c.slug}</td>
                  <td className="num">{c.product_count}</td>
                  <td>{c.is_active ? <Badge tone="b-success">Faol</Badge> : <Badge tone="b-neutral">Nofaol</Badge>}</td>
                  <td className="num">
                    {manage && (
                      <div className="row" style={{ justifyContent: "flex-end", gap: 4 }}>
                        <Button size="sm" variant="ghost" icon="edit" aria-label="Tahrirlash" onClick={() => setEditing(c)} />
                        <Button size="sm" variant="ghost" icon="trash" aria-label="O‘chirish" onClick={() => remove(c)} />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing && <CategoryModal category={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
    </div>
  );
}

function CategoryModal({ category, onClose, onSaved }: { category: Category | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: category?.name ?? "",
    name_ru: category?.name_ru ?? "",
    slug: category?.slug ?? "",
    description: category?.description ?? "",
    description_ru: category?.description_ru ?? "",
    is_active: category?.is_active ?? true,
  });
  const [image, setImage] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: async () => {
      const saved = category ? await api.updateCategory(category.id, form) : await api.createCategory(form);
      if (image) await api.uploadCategoryImage(saved.id, image);
      return saved;
    },
    onSuccess: () => {
      toast.success("Saqlandi");
      onSaved();
    },
    onError: (error) => {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(error);
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={category ? "Kategoriyani tahrirlash" : "Yangi kategoriya"}
      footer={
        <>
          <Button onClick={onClose}>Bekor qilish</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>Saqlash</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextInput label="Nomi" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
        <TextInput label={<>Nomi <span className="lang-tag">RU</span></>} value={form.name_ru} onChange={(e) => setForm({ ...form, name_ru: e.target.value })} />
        <TextInput className="full" label="Slug" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} error={errors.slug} hint="Bo‘sh qoldirilsa nomdan yaratiladi." />
        <TextArea label="Tavsif" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <TextArea label={<>Tavsif <span className="lang-tag">RU</span></>} rows={2} value={form.description_ru} onChange={(e) => setForm({ ...form, description_ru: e.target.value })} />
        <div className="full">
          <div className="label" style={{ marginBottom: 6 }}>Rasm</div>
          <div className="row">
            {(image || category?.image) && (
              <img className="thumb thumb-lg" src={image ? URL.createObjectURL(image) : category!.image!} alt="" />
            )}
            <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
            <Button size="sm" icon="upload" onClick={() => file.current?.click()}>Rasm tanlash</Button>
            <span className="field-hint">Rasm bo‘lmasa, birinchi mahsulot rasmi ishlatiladi.</span>
          </div>
        </div>
        <div className="full">
          <Switch label="Faol" hint="Nofaol kategoriya va uning mahsulotlari do‘konda ko‘rinmaydi." checked={form.is_active} onChange={(is_active) => setForm({ ...form, is_active })} />
        </div>
      </div>
    </Modal>
  );
}
