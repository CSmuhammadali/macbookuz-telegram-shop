import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useAuth } from "../app/auth";
import { Badge, Button, ErrorBox, Loader, Modal, PageHead, Select, Switch, TextInput, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { date } from "../lib/format";
import { PERMISSION_LABELS, ROLE_HINTS, ROLE_LABELS } from "../lib/labels";
import type { Role, StaffUser } from "../lib/types";

export function StaffPage() {
  const client = useQueryClient();
  const { user } = useAuth();
  const staff = useQuery({ queryKey: ["staff"], queryFn: api.staff });
  const [editing, setEditing] = useState<StaffUser | "new" | null>(null);

  if (staff.isPending) return <Loader />;
  if (staff.isError) return <ErrorBox error={staff.error} onRetry={() => staff.refetch()} />;

  return (
    <div className="page">
      <PageHead title="Xodimlar" subtitle="Rollar ruxsatlarni belgilaydi. Xodimni o‘chirish o‘rniga nofaol qiling — tarix saqlanadi." actions={<Button variant="primary" onClick={() => setEditing("new")}>+ Xodim</Button>} />
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Xodim</th><th>Login</th><th>Rol</th><th>Holat</th><th>Oxirgi kirish</th><th /></tr></thead>
            <tbody>
              {staff.data.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 650 }}>{[s.first_name, s.last_name].filter(Boolean).join(" ") || "—"}{s.id === user?.id && <span className="muted small"> (siz)</span>}</td>
                  <td className="tabular">{s.username}</td>
                  <td><Badge tone={s.role === "SUPERADMIN" ? "b-brand" : "b-neutral"} plain>{ROLE_LABELS[s.role]}</Badge></td>
                  <td>{s.is_active ? <Badge tone="b-success">Faol</Badge> : <Badge tone="b-neutral">Nofaol</Badge>}</td>
                  <td className="muted nowrap">{date(s.last_login)}</td>
                  <td className="num"><Button size="sm" variant="ghost" icon="edit" aria-label="Tahrirlash" onClick={() => setEditing(s)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing && (
        <StaffModal
          staff={editing === "new" ? null : editing}
          isSelf={editing !== "new" && editing.id === user?.id}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); client.invalidateQueries({ queryKey: ["staff"] }); }}
        />
      )}
    </div>
  );
}

function StaffModal({ staff, isSelf, onClose, onSaved }: { staff: StaffUser | null; isSelf: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    username: staff?.username ?? "",
    first_name: staff?.first_name ?? "",
    last_name: staff?.last_name ?? "",
    phone: staff?.phone ?? "",
    role: staff?.role ?? ("OPERATOR" as Role),
    is_active: staff?.is_active ?? true,
    password: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const { password, ...rest } = form;
      const payload = isSelf ? { first_name: rest.first_name, last_name: rest.last_name, phone: rest.phone } : rest;
      if (staff) await api.updateStaff(staff.id, password ? { ...payload, password } : payload);
      else await api.createStaff({ ...rest, password });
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
    <Modal open onClose={onClose} title={staff ? `Xodim: ${staff.username}` : "Yangi xodim"} footer={<><Button onClick={onClose}>Bekor qilish</Button><Button variant="primary" loading={saving} onClick={save}>Saqlash</Button></>}>
      <div className="form-grid">
        <TextInput label="Ism" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
        <TextInput label="Familiya" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
        <TextInput label="Login" autoComplete="off" value={form.username} disabled={!!staff} onChange={(e) => setForm({ ...form, username: e.target.value })} error={errors.username} />
        <TextInput label="Telefon" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <Select className="full" label="Rol" value={form.role} disabled={isSelf} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} hint={ROLE_HINTS[form.role]} error={errors.role}>
          {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </Select>
        <TextInput
          className="full"
          label={staff ? "Yangi parol (o‘zgartirmaslik uchun bo‘sh qoldiring)" : "Parol"}
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={errors.password}
          hint="Kamida 10 belgi."
        />
        <div className="full">
          <Switch label="Faol" hint={isSelf ? "O‘zingizni nofaol qila olmaysiz." : "Nofaol xodim tizimga kira olmaydi."} checked={form.is_active} disabled={isSelf} onChange={(is_active) => setForm({ ...form, is_active })} />
        </div>
        {errors.non_field_errors && <div className="full field-error">{errors.non_field_errors}</div>}
        {staff && (
          <div className="full">
            <div className="label" style={{ marginBottom: 6 }}>Ruxsatlar ({ROLE_LABELS[staff.role]})</div>
            <div className="row wrap" style={{ gap: 6 }}>
              {staff.permissions.map((p) => <Badge key={p} tone="b-neutral" plain>{PERMISSION_LABELS[p] ?? p}</Badge>)}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
