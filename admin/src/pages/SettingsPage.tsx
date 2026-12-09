import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useAuth } from "../app/auth";
import { Button, ErrorBox, Loader, MoneyInput, PageHead, Switch, TextArea, TextInput, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { date } from "../lib/format";
import type { StoreSettings } from "../lib/types";

export function SettingsPage() {
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  if (settings.isPending) return <Loader />;
  if (settings.isError) return <ErrorBox error={settings.error} onRetry={() => settings.refetch()} />;
  return <SettingsForm initial={settings.data} />;
}

const RU = <span className="lang-tag">RU</span>;

function SettingsForm({ initial }: { initial: StoreSettings }) {
  const client = useQueryClient();
  const toast = useToast();
  const { can } = useAuth();
  const manage = can("settings.manage");
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  useEffect(() => setForm(initial), [initial]);

  const set = <K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };
  const text = (key: keyof StoreSettings) => ({
    value: String(form[key] ?? ""),
    error: errors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value as never),
  });

  const save = useMutation({
    mutationFn: () => {
      const { updated_at: _ignored, ...payload } = form;
      return api.saveSettings(payload);
    },
    onSuccess: (data) => {
      client.setQueryData(["settings"], data);
      toast.success("Sozlamalar saqlandi. Do‘konda darhol ko‘rinadi.");
    },
    onError: (error) => {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      toast.error(error);
    },
  });

  return (
    <div className="page">
      <PageHead
        title="Sozlamalar"
        subtitle={`Do‘kon ma’lumotlari mijozlarga Mini App va botda ko‘rsatiladi. Oxirgi o‘zgarish: ${date(initial.updated_at)}`}
        actions={
          manage && (
            <>
              {dirty && <Button variant="ghost" onClick={() => setForm(initial)}>Bekor qilish</Button>}
              <Button variant="primary" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>Saqlash</Button>
            </>
          )
        }
      />
      {!manage && <div className="notice" style={{ marginBottom: 16 }}>Faqat ko‘rish rejimi — sozlamalarni super admin o‘zgartiradi.</div>}
      <fieldset disabled={!manage} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} className="stack">
        <div className="card">
          <div className="card-head"><div><h2>Do‘kon</h2><p>Bo‘sh maydonlar mijozga ko‘rsatilmaydi — hech narsa o‘ylab topilmaydi.</p></div></div>
          <div className="card-body form-grid">
            <TextInput label="Do‘kon nomi" {...text("store_name")} />
            <div />
            <TextInput label="Shior" {...text("tagline")} />
            <TextInput label={<>Shior {RU}</>} {...text("tagline_ru")} />
            <TextInput label="Manzil" {...text("address")} />
            <TextInput label={<>Manzil {RU}</>} {...text("address_ru")} />
            <TextInput label="Xarita havolasi" placeholder="https://" {...text("map_url")} />
            <TextInput label="Ish vaqti" placeholder="Masalan: Du–Sh 10:00–20:00" {...text("working_hours")} />
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h2>Aloqa</h2></div>
          <div className="card-body form-grid">
            <TextInput label="Telefon" placeholder="+998 __ ___ __ __" {...text("phone")} />
            <TextInput label="Qo‘shimcha telefon" {...text("phone_secondary")} />
            <TextInput label="Telegram yordam (username)" placeholder="masalan, macbookuz_support" {...text("support_username")} hint="@ belgisisiz. Mini App va botdagi «Yordam» tugmasi shu yerga olib boradi." />
            <TextInput label="Email" type="email" {...text("email")} />
            <TextInput label="Instagram" placeholder="https://instagram.com/…" {...text("instagram_url")} />
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h2>Yetkazib berish va olib ketish</h2></div>
          <div className="card-body form-grid">
            <div>
              <Switch label="Yetkazib berish" checked={form.delivery_enabled} onChange={(v) => set("delivery_enabled", v)} />
              <Switch label="Do‘kondan olib ketish" checked={form.pickup_enabled} onChange={(v) => set("pickup_enabled", v)} />
              {errors.non_field_errors && <p className="field-error">{errors.non_field_errors}</p>}
            </div>
            <MoneyInput
              label="Yetkazib berish narxi (so‘m)"
              value={form.delivery_fee}
              onChange={(v) => set("delivery_fee", v)}
              error={errors.delivery_fee}
              hint="Bo‘sh — «menejer bilan kelishiladi», 0 — bepul."
            />
            <TextArea label="Yetkazib berish haqida" rows={3} {...text("delivery_info")} />
            <TextArea label={<>Yetkazib berish haqida {RU}</>} rows={3} {...text("delivery_info_ru")} />
            <TextArea label="Olib ketish haqida" rows={3} {...text("pickup_info")} />
            <TextArea label={<>Olib ketish haqida {RU}</>} rows={3} {...text("pickup_info_ru")} />
            <TextArea label="Kafolat shartlari" rows={3} {...text("warranty_info")} />
            <TextArea label={<>Kafolat shartlari {RU}</>} rows={3} {...text("warranty_info_ru")} />
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h2>Savdo</h2></div>
          <div className="card-body form-grid">
            <TextInput label="Valyuta belgisi" {...text("currency_label")} />
            <TextInput label={<>Valyuta belgisi {RU}</>} {...text("currency_label_ru")} />
            <TextInput label="«Kam qoldi» chegarasi (dona)" type="number" min={0} value={form.low_stock_threshold} error={errors.low_stock_threshold} onChange={(e) => set("low_stock_threshold", Math.max(0, Number(e.target.value) || 0))} />
            <TextInput label="Bir mahsulotdan maksimal soni" type="number" min={1} value={form.max_quantity_per_item} error={errors.max_quantity_per_item} onChange={(e) => set("max_quantity_per_item", Math.max(1, Number(e.target.value) || 1))} />
            <TextInput className="full" label="Buyurtmalar guruhi (chat ID)" placeholder="-100…" {...text("orders_chat_id")} hint="Yangi buyurtmalar haqida xabar boradigan Telegram guruh. Bot guruhga qo‘shilgan bo‘lishi kerak. Bo‘sh bo‘lsa xodimlarga xabar yuborilmaydi." />
          </div>
        </div>
      </fieldset>
    </div>
  );
}
