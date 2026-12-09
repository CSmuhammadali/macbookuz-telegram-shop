import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { Button, TextInput } from "../components/ui";
import { api, ApiError } from "../lib/api";

export function LoginPage() {
  const client = useQueryClient();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError("Login va parolni kiriting.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const user = await api.login(username.trim(), password);
      client.setQueryData(["me"], user);
    } catch (e) {
      setError(e instanceof ApiError ? e.display : "Server bilan aloqa yo‘q.");
      setPassword("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "radial-gradient(120% 80% at 50% 0%, #fff 0%, var(--bg) 60%)" }}>
      <form onSubmit={submit} className="card" style={{ width: "100%", maxWidth: 380, padding: 28, boxShadow: "var(--shadow-2)" }} noValidate>
        <div className="brand" style={{ padding: "0 0 22px" }}>
          <img src="/dashboard/logo-mark.svg" width={40} height={40} alt="" />
          <div>
            <b>MACBOOK<span>UZ</span></b>
            <small>Boshqaruv paneli</small>
          </div>
        </div>
        <h1 style={{ fontSize: 20, fontWeight: 750 }}>Tizimga kirish</h1>
        <p className="muted" style={{ marginTop: 4, marginBottom: 20 }}>Xodim login va parolingiz bilan kiring.</p>
        <div className="stack" style={{ gap: 14 }}>
          <TextInput label="Login" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
          <TextInput label="Parol" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && (
            <div className="notice danger" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" variant="primary" loading={loading} style={{ height: 42 }}>
            Kirish
          </Button>
        </div>
      </form>
    </div>
  );
}
