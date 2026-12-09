import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useAuth } from "../app/auth";
import { Badge, Button, ErrorBox, Loader, Modal, PageHead, Select, Switch, TextInput, useConfirm, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import type { Attribute, AttributeValue } from "../lib/types";

export function AttributesPage() {
  const client = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const manage = can("catalog.manage");
  const attributes = useQuery({ queryKey: ["attributes"], queryFn: api.attributes });
  const [editing, setEditing] = useState<Attribute | "new" | null>(null);
  const [valueFor, setValueFor] = useState<{ attribute: Attribute; value: AttributeValue | null } | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ["attributes"] });

  const removeAttribute = async (attribute: Attribute) => {
    if (!(await confirm({ title: `«${attribute.name}» o‘chirilsinmi?`, text: "Variantlarda ishlatilgan xususiyatni o‘chirib bo‘lmaydi.", confirmLabel: "O‘chirish", danger: true }))) return;
    try {
      await api.deleteAttribute(attribute.id);
      refresh();
    } catch (error) {
      toast.error(error);
    }
  };

  const removeValue = async (value: AttributeValue) => {
    if (!(await confirm({ title: `«${value.value}» o‘chirilsinmi?`, confirmLabel: "O‘chirish", danger: true }))) return;
    try {
      await api.deleteValue(value.id);
      refresh();
    } catch (error) {
      toast.error(error);
    }
  };

  if (attributes.isPending) return <Loader />;
  if (attributes.isError) return <ErrorBox error={attributes.error} onRetry={() => attributes.refetch()} />;

  return (
    <div className="page">
      <PageHead
        title="Xususiyatlar"
        subtitle="Variantlar farq qiladigan o‘lchamlar: chip, xotira, rang, ekran va h.k. Har qanday mahsulot turiga mos."
        actions={manage && <Button variant="primary" onClick={() => setEditing("new")}>+ Xususiyat</Button>}
      />
      {attributes.data.length === 0 && <div className="card card-pad muted">Hali xususiyat yo‘q.</div>}
      <div className="grid grid-2">
        {attributes.data.map((attribute) => (
          <div key={attribute.id} className="card">
            <div className="card-head">
              <div>
                <h2>
                  {attribute.name} {attribute.name_ru && <span className="muted" style={{ fontWeight: 500 }}>· {attribute.name_ru}</span>}
                </h2>
                <p>
                  <code>{attribute.code}</code> · {attribute.kind === "COLOR" ? "Rang" : "Matn"}
                  {attribute.is_filterable ? " · katalog filtrida" : ""}
                </p>
              </div>
              {manage && (
                <div className="row" style={{ gap: 4 }}>
                  <Button size="sm" variant="ghost" icon="edit" aria-label="Tahrirlash" onClick={() => setEditing(attribute)} />
                  <Button size="sm" variant="ghost" icon="trash" aria-label="O‘chirish" onClick={() => removeAttribute(attribute)} />
                </div>
              )}
            </div>
            <div className="card-body">
              <div className="row wrap" style={{ gap: 8 }}>
                {attribute.values.map((value) => (
                  <button
                    key={value.id}
                    type="button"
                    className="chip"
                    disabled={!manage}
                    onClick={() => setValueFor({ attribute, value })}
                    title={`${value.variants_count} ta variantda`}
                  >
                    {attribute.kind === "COLOR" && <span className="swatch" style={{ background: value.color_hex || "#ccc" }} />}
                    {value.value}
                    <span className="muted small tabular">{value.variants_count}</span>
                  </button>
                ))}
                {manage && (
                  <button type="button" className="chip" style={{ color: "var(--brand)" }} onClick={() => setValueFor({ attribute, value: null })}>
                    + Qiymat
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && <AttributeModal attribute={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
      {valueFor && (
        <ValueModal
          attribute={valueFor.attribute}
          value={valueFor.value}
          onClose={() => setValueFor(null)}
          onDelete={valueFor.value ? () => { const v = valueFor.value!; setValueFor(null); removeValue(v); } : undefined}
          onSaved={() => { setValueFor(null); refresh(); }}
        />
      )}
    </div>
  );
}

function AttributeModal({ attribute, onClose, onSaved }: { attribute: Attribute | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: attribute?.name ?? "",
    name_ru: attribute?.name_ru ?? "",
    code: attribute?.code ?? "",
    kind: attribute?.kind ?? "TEXT",
    sort_order: attribute?.sort_order ?? 0,
    is_filterable: attribute?.is_filterable ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      if (attribute) await api.updateAttribute(attribute.id, form);
      else await api.createAttribute(form);
      toast.success("Saqlandi");
      onSaved();
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(error);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={attribute ? "Xususiyatni tahrirlash" : "Yangi xususiyat"} footer={<><Button onClick={onClose}>Bekor qilish</Button><Button variant="primary" loading={saving} onClick={save}>Saqlash</Button></>}>
      <div className="form-grid">
        <TextInput label="Nomi" placeholder="Masalan, Operativ xotira" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
        <TextInput label={<>Nomi <span className="lang-tag">RU</span></>} value={form.name_ru} onChange={(e) => setForm({ ...form, name_ru: e.target.value })} />
        <TextInput label="Kod" placeholder="ram" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} error={errors.code} hint="Lotin harflari; bo‘sh bo‘lsa nomdan." />
        <Select label="Turi" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as "TEXT" | "COLOR" })}>
          <option value="TEXT">Matn</option>
          <option value="COLOR">Rang (namuna bilan)</option>
        </Select>
        <TextInput label="Tartib" type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 0 })} hint="Tanlov va nomlarda shu tartibda chiqadi." />
        <div style={{ alignSelf: "end" }}>
          <Switch label="Katalog filtrida" checked={form.is_filterable} onChange={(is_filterable) => setForm({ ...form, is_filterable })} />
        </div>
      </div>
    </Modal>
  );
}

function ValueModal({ attribute, value, onClose, onSaved, onDelete }: {
  attribute: Attribute;
  value: AttributeValue | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ value: value?.value ?? "", value_ru: value?.value_ru ?? "", color_hex: value?.color_hex ?? "#000000", sort_order: value?.sort_order ?? attribute.values.length });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const payload = { ...form, color_hex: attribute.kind === "COLOR" ? form.color_hex : "" };
    try {
      if (value) await api.updateValue(value.id, payload);
      else await api.createValue(attribute.id, payload);
      onSaved();
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(error);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`${attribute.name}: ${value ? "qiymatni tahrirlash" : "yangi qiymat"}`}
      footer={
        <>
          {onDelete && (
            <Button variant="danger" style={{ marginRight: "auto" }} disabled={(value?.variants_count ?? 0) > 0} title={value?.variants_count ? "Variantlarda ishlatilmoqda" : undefined} onClick={onDelete}>
              O‘chirish
            </Button>
          )}
          <Button onClick={onClose}>Bekor qilish</Button>
          <Button variant="primary" loading={saving} onClick={save}>Saqlash</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextInput label="Qiymat" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} error={errors.value} autoFocus />
        <TextInput label={<>Qiymat <span className="lang-tag">RU</span></>} value={form.value_ru} onChange={(e) => setForm({ ...form, value_ru: e.target.value })} />
        {attribute.kind === "COLOR" && (
          <div className="field">
            <label>Rang</label>
            <div className="row">
              <input type="color" value={form.color_hex || "#000000"} onChange={(e) => setForm({ ...form, color_hex: e.target.value })} aria-label="Rang tanlash" style={{ width: 44, height: 38, border: 0, padding: 0, background: "none" }} />
              <input className="input" value={form.color_hex} onChange={(e) => setForm({ ...form, color_hex: e.target.value })} aria-label="HEX" />
            </div>
            {errors.color_hex && <span className="field-error">{errors.color_hex}</span>}
          </div>
        )}
        <TextInput label="Tartib" type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 0 })} />
        {value && value.variants_count > 0 && (
          <div className="full"><Badge tone="b-info" plain>{value.variants_count} ta variantda ishlatilmoqda</Badge></div>
        )}
      </div>
    </Modal>
  );
}
