"use client";
import { useEffect, useState } from "react";

type FeeRule = { id: string; code: string; module: string; operation: string; fee_type: string; fee_value: number; min_fee: number; max_fee: number; active: boolean };
const empty = { code: "", module: "microcredit", operation: "origination", fee_type: "flat", fee_value: 0, min_fee: 0, max_fee: 0, active: true };

export default function AdminFeeRulesPage() {
  const [items, setItems] = useState<FeeRule[]>([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/core/admin/fee-rules");
    const json = (await res.json()) as { feeRules?: FeeRule[]; error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else setItems(json.feeRules || []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setMsg(null);
    const res = await fetch("/api/core/admin/fee-rules", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) { setError(json.error || "Erreur"); return; }
    setMsg("Règle de frais créée."); setForm(empty); await load();
  }
  async function toggle(r: FeeRule) {
    const res = await fetch("/api/core/admin/fee-rules", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, active: !r.active }) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else await load();
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card"><h1 style={{ fontSize: "1.4rem", fontWeight: 800 }}>Frais &amp; règles</h1><p className="muted">Configuration transparente des frais par module/opération.</p></div>
      {msg && <div className="card" style={{ borderColor: "#86efac", color: "#166534" }}>{msg}</div>}
      {error && <div className="card" style={{ borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}
      <div className="card">
        <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Nouvelle règle</h2>
        <form onSubmit={submit} className="grid grid-3" style={{ gap: ".75rem" }}>
          <label className="label">Code<input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required /></label>
          <label className="label">Module<input className="input" value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })} placeholder="microcredit/business/telecom/wallet" /></label>
          <label className="label">Opération<input className="input" value={form.operation} onChange={(e) => setForm({ ...form, operation: e.target.value })} placeholder="origination/transfer..." /></label>
          <label className="label">Type<select className="input" value={form.fee_type} onChange={(e) => setForm({ ...form, fee_type: e.target.value })}><option value="flat">Fixe</option><option value="percent">%</option></select></label>
          <label className="label">Valeur<input className="input" type="number" value={form.fee_value} onChange={(e) => setForm({ ...form, fee_value: Number(e.target.value) })} /></label>
          <label className="label">Min / Max
            <div style={{display:"flex",gap:".5rem"}}><input className="input" type="number" value={form.min_fee} onChange={(e) => setForm({ ...form, min_fee: Number(e.target.value) })} /><input className="input" type="number" value={form.max_fee} onChange={(e) => setForm({ ...form, max_fee: Number(e.target.value) })} /></div>
          </label>
          <div><button className="btn btn-primary">Créer la règle</button></div>
        </form>
      </div>
      <div className="card"><div style={{ overflowX: "auto" }}>
        <table className="table"><thead><tr><th>Code</th><th>Module</th><th>Opération</th><th>Type</th><th>Valeur</th><th>Min/Max</th><th>Actif</th><th>Action</th></tr></thead>
          <tbody>{items.map((r) => <tr key={r.id}><td>{r.code}</td><td>{r.module}</td><td>{r.operation}</td><td>{r.fee_type}</td><td>{r.fee_value}</td><td>{r.min_fee}/{r.max_fee}</td><td>{r.active?"Oui":"Non"}</td><td><button className="btn btn-outline" style={{padding:".35rem .6rem",fontSize:".8rem"}} onClick={() => void toggle(r)}>{r.active?"Désactiver":"Activer"}</button></td></tr>)}</tbody>
        </table>
      </div></div>
    </div>
  );
}
