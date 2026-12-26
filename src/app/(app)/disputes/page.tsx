"use client";
import { useEffect, useState } from "react";

type Dispute = { id: string; entity_type: string; status: string; reason: string; created_at?: string };

export default function DisputesPage() {
  const [items, setItems] = useState<Dispute[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({ entityType: "loan", entityId: "", reason: "" });

  async function load() {
    const res = await fetch("/api/core/disputes");
    const json = (await res.json()) as { disputes?: Dispute[]; error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else setItems(json.disputes || []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setMsg(null);
    const res = await fetch("/api/core/disputes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else { setMsg("Litige ouvert. Un agent humain traitera la demande."); setForm({ entityType: "loan", entityId: "", reason: "" }); await load(); }
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card">
        <h1 style={{ fontSize: "1.6rem", fontWeight: 800 }}>Litiges &amp; réclamations</h1>
        <p className="muted">Ouvrez un litige sur une opération. Traitement humain, traçable.</p>
      </div>
      {msg && <div className="card" style={{ borderColor: "#86efac", color: "#166534" }}>{msg}</div>}
      {error && <div className="card" style={{ borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}
      <div className="grid grid-2" style={{ gap: "1rem" }}>
        <div className="card">
          <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Ouvrir un litige</h2>
          <form onSubmit={submit} style={{ display: "grid", gap: ".6rem" }}>
            <select className="input" value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value })}>
              <option value="loan">Prêt</option>
              <option value="telecom_transaction">Transaction télécom</option>
              <option value="wallet_transaction">Transaction portefeuille</option>
              <option value="credit_application">Demande de crédit</option>
              <option value="company">Entreprise</option>
            </select>
            <input className="input" placeholder="ID de l&apos;élément (UUID)" value={form.entityId} onChange={(e) => setForm({ ...form, entityId: e.target.value })} required />
            <textarea className="input" rows={4} placeholder="Raison du litige (minimum 10 caractères)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required />
            <button className="btn btn-primary">Soumettre</button>
          </form>
        </div>
        <div className="card">
          <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Mes litiges</h2>
          <div style={{ display: "grid", gap: ".5rem" }}>
            {items.length === 0 ? <p className="muted">Aucun litige.</p> : items.map((d) => (
              <div key={d.id} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: ".6rem .75rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem" }}><strong>{d.entity_type}</strong><span className="badge">{d.status}</span></div>
                <div className="muted" style={{ fontSize: ".82rem" }}>{d.reason}</div>
                <div className="muted" style={{ fontSize: ".78rem" }}>{d.created_at?.slice(0, 19).replace("T", " ")}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
