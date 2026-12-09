import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useAuth } from "../../app/auth";
import { Badge, Button, Modal, MoneyInput, Select, StockBadge, Switch, TextInput, useConfirm, useToast } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { date, money } from "../../lib/format";
import { MOVEMENT_LABELS } from "../../lib/labels";
import type { Attribute, Product, Variant, VariantInput } from "../../lib/types";

export function VariantsCard({ product, attributes, onChanged }: { product: Product; attributes: Attribute[]; onChanged: () => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Variant | "new" | null>(null);
  const [stockFor, setStockFor] = useState<Variant | null>(null);
  const [historyFor, setHistoryFor] = useState<Variant | null>(null);
  const manage = can("catalog.manage");

  const remove = async (variant: Variant) => {
    const ok = await confirm({
      title: "Variantni o‘chirish",
      text: "Variant va uning ombor tarixi o‘chiriladi. Avvalgi buyurtmalardagi ma’lumotlar saqlanib qoladi. Sotuvdan vaqtincha olish uchun o‘chirish o‘rniga «Faol»ni o‘chiring.",
      confirmLabel: "O‘chirish",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteVariant(variant.id);
      toast.success("Variant o‘chirildi");
      onChanged();
    } catch (error) {
      toast.error(error);
    }
  };

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Variantlar va zaxira</h2>
          <p>Har bir konfiguratsiya — alohida SKU, narx va ombor qoldig‘i.</p>
        </div>
        {manage && (
          <Button variant="primary" size="sm" onClick={() => setEditing("new")}>
            + Variant
          </Button>
        )}
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Konfiguratsiya</th>
              <th>SKU</th>
              <th className="num">Narx</th>
              <th className="num">Zaxira</th>
              <th>Holat</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {product.variants.length === 0 && (
              <tr>
                <td colSpan={6} className="empty-row">
                  Variant yo‘q — mahsulot do‘konda ko‘rinmaydi. Kamida bitta variant qo‘shing.
                </td>
              </tr>
            )}
            {product.variants.map((v) => (
              <tr key={v.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{v.label || "Asosiy"}</div>
                  <div className="small muted">
                    {v.condition === "USED" ? "Ishlatilgan" : "Yangi"} · {v.warranty_months > 0 ? `${v.warranty_months} oy kafolat` : "Kafolatsiz"}
                  </div>
                </td>
                <td className="small tabular">{v.sku}</td>
                <td className="num">
                  <div className="strong">{money(v.price)}</div>
                  {v.compare_at_price && (
                    <div className="small muted">
                      <s>{money(v.compare_at_price)}</s> −{v.discount_percent}%
                    </div>
                  )}
                </td>
                <td className="num">
                  <button type="button" style={{ border: 0, background: "none" }} onClick={() => setHistoryFor(v)} title="Ombor tarixi">
                    <StockBadge quantity={v.quantity} status={v.stock_status} />
                  </button>
                </td>
                <td>
                  <div className="row" style={{ gap: 6 }}>
                    {v.is_active ? <Badge tone="b-success">Faol</Badge> : <Badge tone="b-neutral">Nofaol</Badge>}
                    {v.is_default && <Badge tone="b-brand" plain>Asosiy</Badge>}
                  </div>
                </td>
                <td className="num">
                  <div className="row" style={{ justifyContent: "flex-end", gap: 4 }}>
                    {can("inventory.manage") && (
                      <Button size="sm" onClick={() => setStockFor(v)}>
                        Zaxira
                      </Button>
                    )}
                    {manage && <Button size="sm" variant="ghost" icon="edit" aria-label="Tahrirlash" onClick={() => setEditing(v)} />}
                    {manage && <Button size="sm" variant="ghost" icon="trash" aria-label="O‘chirish" onClick={() => remove(v)} />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <VariantModal
          product={product}
          attributes={attributes}
          variant={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      )}
      {stockFor && (
        <StockModal
          variant={stockFor}
          onClose={() => setStockFor(null)}
          onSaved={() => {
            setStockFor(null);
            onChanged();
          }}
        />
      )}
      {historyFor && <MovementsModal variant={historyFor} onClose={() => setHistoryFor(null)} />}
    </div>
  );
}

function VariantModal({ product, attributes, variant, onClose, onSaved }: {
  product: Product;
  attributes: Attribute[];
  variant: Variant | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const initialValues = Object.fromEntries(
    attributes.map((a) => [a.id, a.values.find((v) => variant?.value_ids.includes(v.id))?.id ?? 0]),
  ) as Record<number, number>;
  const [values, setValues] = useState<Record<number, number>>(initialValues);
  const [form, setForm] = useState({
    sku: variant?.sku ?? "",
    condition: variant?.condition ?? "NEW",
    warranty_months: variant?.warranty_months ?? 12,
    price: variant?.price ?? null as number | null,
    compare_at_price: variant?.compare_at_price ?? null as number | null,
    is_active: variant?.is_active ?? true,
    is_default: variant?.is_default ?? product.variants.length === 0,
    stock: 0,
    threshold: variant?.threshold ?? null as number | null,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: () => {
      if (!form.price) throw new ApiError(400, "invalid", "Narxni kiriting.", { price: ["Narxni kiriting."] });
      const payload: VariantInput = {
        sku: form.sku.trim(),
        value_ids: Object.values(values).filter(Boolean),
        condition: form.condition as VariantInput["condition"],
        warranty_months: Number(form.warranty_months) || 0,
        price: form.price,
        compare_at_price: form.compare_at_price,
        is_active: form.is_active,
        is_default: form.is_default,
        low_stock_threshold: form.threshold,
      };
      if (!variant) payload.stock = form.stock;
      return variant ? api.updateVariant(variant.id, payload) : api.createVariant(product.id, payload);
    },
    onSuccess: () => {
      toast.success(variant ? "Variant saqlandi" : "Variant qo‘shildi");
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
      wide
      onClose={onClose}
      title={variant ? `Variantni tahrirlash · ${variant.sku}` : "Yangi variant"}
      footer={
        <>
          <Button onClick={onClose}>Bekor qilish</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>
            Saqlash
          </Button>
        </>
      }
    >
      <div className="stack">
        <div>
          <div className="label" style={{ marginBottom: 8 }}>Konfiguratsiya</div>
          {attributes.length === 0 ? (
            <p className="muted small">Xususiyatlar yo‘q. «Xususiyatlar» bo‘limida (masalan, Xotira, Rang) yarating.</p>
          ) : (
            <div className="form-grid">
              {attributes.map((attribute) => (
                <Select
                  key={attribute.id}
                  label={attribute.name}
                  value={values[attribute.id] ?? 0}
                  onChange={(e) => setValues((v) => ({ ...v, [attribute.id]: Number(e.target.value) }))}
                >
                  <option value={0}>— tanlanmagan —</option>
                  {attribute.values.map((value) => (
                    <option key={value.id} value={value.id}>{value.value}</option>
                  ))}
                </Select>
              ))}
            </div>
          )}
          {errors.value_ids && <p className="field-error" style={{ marginTop: 8 }}>{errors.value_ids}</p>}
        </div>
        <div className="divider" />
        <div className="form-grid">
          <MoneyInput label="Narx (so‘m)" value={form.price} onChange={(price) => setForm({ ...form, price })} error={errors.price} />
          <MoneyInput
            label="Eski narx (chegirma uchun)"
            value={form.compare_at_price}
            onChange={(compare_at_price) => setForm({ ...form, compare_at_price })}
            error={errors.compare_at_price}
            hint="Bo‘sh qoldirsangiz chegirma ko‘rsatilmaydi."
          />
          <Select label="Holati" value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as "NEW" | "USED" })}>
            <option value="NEW">Yangi</option>
            <option value="USED">Ishlatilgan</option>
          </Select>
          <TextInput
            label="Kafolat (oy)"
            type="number"
            min={0}
            max={120}
            value={form.warranty_months}
            onChange={(e) => setForm({ ...form, warranty_months: Number(e.target.value) })}
            error={errors.warranty_months}
          />
          <TextInput label="SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} error={errors.sku} hint="Bo‘sh qoldirilsa avtomatik yaratiladi." />
          {variant ? (
            <TextInput
              label="Kam qoldi chegarasi"
              type="number"
              min={0}
              value={form.threshold ?? ""}
              placeholder="Do‘kon sozlamasi"
              onChange={(e) => setForm({ ...form, threshold: e.target.value === "" ? null : Number(e.target.value) })}
            />
          ) : (
            <TextInput label="Boshlang‘ich zaxira (dona)" type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: Math.max(0, Number(e.target.value)) })} />
          )}
        </div>
        <div>
          <Switch label="Faol" hint="Nofaol variant do‘konda ko‘rinmaydi va sotilmaydi." checked={form.is_active} onChange={(is_active) => setForm({ ...form, is_active })} />
          <Switch label="Asosiy variant" hint="Mahsulot sahifasi shu konfiguratsiya bilan ochiladi." checked={form.is_default} onChange={(is_default) => setForm({ ...form, is_default })} />
        </div>
      </div>
    </Modal>
  );
}

function StockModal({ variant, onClose, onSaved }: { variant: Variant; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [quantity, setQuantity] = useState(variant.quantity);
  const [note, setNote] = useState("");
  const save = useMutation({
    mutationFn: () => api.setStock(variant.id, quantity, note.trim()),
    onSuccess: () => {
      toast.success("Zaxira yangilandi");
      onSaved();
    },
    onError: toast.error,
  });
  const delta = quantity - variant.quantity;
  return (
    <Modal
      open
      onClose={onClose}
      title="Zaxirani o‘zgartirish"
      footer={
        <>
          <Button onClick={onClose}>Bekor qilish</Button>
          <Button variant="primary" loading={save.isPending} disabled={delta === 0} onClick={() => save.mutate()}>
            Saqlash
          </Button>
        </>
      }
    >
      <div className="stack">
        <p className="muted">
          {variant.label || variant.sku} · hozir <b style={{ color: "var(--text)" }}>{variant.quantity} dona</b>
        </p>
        <div className="row">
          <Button icon="minus" aria-label="Kamaytirish" onClick={() => setQuantity((q) => Math.max(0, q - 1))} />
          <input
            className="input tabular"
            style={{ width: 120, textAlign: "center", fontSize: 18, fontWeight: 700 }}
            type="number"
            min={0}
            aria-label="Yangi qoldiq"
            value={quantity}
            onChange={(e) => setQuantity(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
          />
          <Button icon="plus" aria-label="Ko‘paytirish" onClick={() => setQuantity((q) => q + 1)} />
          {delta !== 0 && (
            <Badge tone={delta > 0 ? "b-success" : "b-warning"} plain>
              {delta > 0 ? `+${delta}` : delta}
            </Badge>
          )}
        </div>
        <TextInput label="Izoh (ixtiyoriy)" placeholder="Masalan: yangi partiya keldi" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        <p className="field-hint">Har bir o‘zgarish ombor tarixida va audit jurnalida saqlanadi.</p>
      </div>
    </Modal>
  );
}

function MovementsModal({ variant, onClose }: { variant: Variant; onClose: () => void }) {
  const movements = useQuery({ queryKey: ["movements", variant.id], queryFn: () => api.movements(variant.id) });
  return (
    <Modal open wide onClose={onClose} title={`Ombor tarixi · ${variant.sku}`}>
      {movements.isPending ? (
        <p className="muted">Yuklanmoqda…</p>
      ) : movements.isError ? (
        <p className="field-error">Tarixni yuklab bo‘lmadi.</p>
      ) : movements.data.results.length === 0 ? (
        <p className="muted">Hali harakat yo‘q.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Sana</th>
              <th>Sabab</th>
              <th className="num">O‘zgarish</th>
              <th className="num">Qoldiq</th>
              <th>Kim</th>
            </tr>
          </thead>
          <tbody>
            {movements.data.results.map((m) => (
              <tr key={m.id}>
                <td className="nowrap muted">{date(m.created_at)}</td>
                <td>
                  {MOVEMENT_LABELS[m.reason]}
                  {m.order_number && <span className="small muted"> · {m.order_number}</span>}
                  {m.note && <div className="small muted">{m.note}</div>}
                </td>
                <td className="num" style={{ color: m.delta < 0 ? "var(--danger)" : "var(--success)", fontWeight: 650 }}>
                  {m.delta > 0 ? `+${m.delta}` : m.delta}
                </td>
                <td className="num">{m.quantity_after}</td>
                <td>{m.actor_name || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}
