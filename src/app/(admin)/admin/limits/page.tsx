"use client";
import { useEffect, useState } from "react";

type LimitRow = { id: string; user_id: string; level: number; max_amount: number; available_amount: number; outstanding_amount: number; profile?: { full_name?: string; email?: string } };
const empty = { userId: "", level: 1, maxAmount: 500, availableAmount: 500 };

export default function AdminLimitsPage() {
  const [items, setItems] = useState<LimitRow[]>([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/core/admin/limits");
    const json = (await res.json()) as { limits?: LimitRow[]; error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else setItems(json.limits || []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setMsg(null);
    const res = await fetch("/api/core/admin/limits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) { setError(json.error || "Erreur"); return; }
    setMsg("Limite enregistrée."); setForm(empty); await load();
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card"><h1 style={{ fontSize: "1.4rem", fontWeight: 800 }}>Limites clients</h1><p className="muted">Définir le niveau et les plafonds de crédit par utilisateur.</p></div>
      {msg && <div className="card" style={{ borderColor: "#86efac", color: "#166534" }}>{msg}</div>}
      {error && <div className="card" style={{ borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}
      <div className="card">
        <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Créer / mettre à jour une limite</h2>
        <form onSubmit={submit} className="grid grid-2" style={{ gap: ".75rem" }}>
          <label className="label">ID utilisateur (UUID)<input className="input" value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} required /></label>
          <label className="label">Niveau<input className="input" type="number" min={1} max={10} value={form.level} onChange={(e) => setForm({ ...form, level: Number(e.target.value) })} /></label>
          <label className="label">Plafond max (HTG)<input className="input" type="number" value={form.maxAmount} onChange={(e) => setForm({ ...form, maxAmount: Number(e.target.value) })} /></label>
          <label className="label">Disponible (HTG)<input className="input" type="number" value={form.availableAmount} onChange={(e) => setForm({ ...form, availableAmount: Number(e.target.value) })} /></label>
          <div><button className="btn btn-primary">Enregistrer</button></div>
        </form>
      </div>
      <div className="card">
        <div style={{ overflowX: "auto" }}>
          <table className="table"><thead><tr><th>Client</th><th>Niveau</th><th>Max</th><th>Disponible</th><th>Encours</th></tr></thead>
            <tbody>{items.map((l) => <tr key={l.id}><td>{l.profile?.full_name || l.user_id}<div className="muted" style={{fontSize:".78rem"}}>{l.profile?.email}</div></td><td>{l.level}</td><td>{l.max_amount}</td><td>{l.available_amount}</td><td>{l.outstanding_amount}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
