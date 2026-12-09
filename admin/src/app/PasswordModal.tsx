import { useState } from "react";

import { Button, Modal, TextInput, useToast } from "../components/ui";
import { api, ApiError } from "../lib/api";

export function PasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const close = () => {
    setCurrent("");
    setNext("");
    setRepeat("");
    setError("");
    onClose();
  };

  const save = async () => {
    if (next.length < 10) return setError("Yangi parol kamida 10 belgidan iborat bo‘lsin.");
    if (next !== repeat) return setError("Yangi parollar mos kelmadi.");
    setSaving(true);
    try {
      await api.changePassword(current, next);
      toast.success("Parol o‘zgartirildi");
      close();
    } catch (e) {
      setError(e instanceof ApiError ? e.display : "Xatolik yuz berdi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Parolni o‘zgartirish"
      footer={
        <>
          <Button onClick={close}>Bekor qilish</Button>
          <Button variant="primary" loading={saving} onClick={save}>
            Saqlash
          </Button>
        </>
      }
    >
      <div className="stack" style={{ gap: 14 }}>
        <TextInput label="Joriy parol" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <TextInput label="Yangi parol" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} hint="Kamida 10 belgi, oddiy so‘zlardan iborat bo‘lmasin." />
        <TextInput label="Yangi parolni takrorlang" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        {error && <div className="notice danger">{error}</div>}
      </div>
    </Modal>
  );
}
