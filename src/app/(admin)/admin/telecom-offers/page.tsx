"use client";
import { useEffect, useState } from "react";

type Offer = { id: string; code: string; name: string; offer_type: string; amount_htg: number; is_active: boolean; is_sandbox: boolean; provider?: { code?: string; name?: string } };
const empty = { provider_code: "digicel", code: "", name: "", offer_type: "airtime", amount_htg: 100, is_active: true, is_sandbox: true };

export default function AdminTelecomOffersPage() {
  const [items, setItems] = useState<Offer[]>([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/core/admin/telecom-offers");
    const json = (await res.json()) as { offers?: Offer[]; error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else setItems(json.offers || []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setMsg(null);
    const res = await fetch("/api/core/admin/telecom-offers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) { setError(json.error || "Erreur"); return; }
    setMsg("Offre créée (sandbox)."); setForm(empty); await load();
  }
  async function toggle(o: Offer) {
    const res = await fetch("/api/core/admin/telecom-offers", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id, is_active: !o.is_active }) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else await load();
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card"><h1 style={{ fontSize: "1.4rem", fontWeight: 800 }}>Offres télécom (catalogue sandbox)</h1><p className="muted">Catalogue administrable. Aucune livraison opérateur réelle tant que l&apos;intégration n&apos;est pas active.</p></div>
      {msg && <div className="card" style={{ borderColor: "#86efac", color: "#166534" }}>{msg}</div>}
      {error && <div className="card" style={{ borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}
      <div className="card">
        <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Nouvelle offre</h2>
        <form onSubmit={submit} className="grid grid-3" style={{ gap: ".75rem" }}>
          <label className="label">Opérateur<select className="input" value={form.provider_code} onChange={(e) => setForm({ ...form, provider_code: e.target.value })}><option value="digicel">Digicel</option><option value="natcom">Natcom</option></select></label>
          <label className="label">Code<input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required /></label>
          <label className="label">Nom<input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label className="label">Type<select className="input" value={form.offer_type} onChange={(e) => setForm({ ...form, offer_type: e.target.value })}><option value="airtime">Airtime</option><option value="data_bundle">Data</option><option value="mixed">Mixte</option></select></label>
          <label className="label">Montant (HTG)<input className="input" type="number" value={form.amount_htg} onChange={(e) => setForm({ ...form, amount_htg: Number(e.target.value) })} /></label>
          <div style={{ display: "flex", gap: "1rem", alignItems: "center", paddingTop: "1.4rem" }}>
            <label style={{ display: "flex", gap: ".4rem", alignItems: "center", fontSize: ".9rem" }}><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Actif</label>
            <button className="btn btn-primary">Créer l&apos;offre</button>
          </div>
        </form>
      </div>
      <div className="card"><div style={{ overflowX: "auto" }}>
        <table className="table"><thead><tr><th>Opérateur</th><th>Code</th><th>Nom</th><th>Type</th><th>Montant HTG</th><th>Actif</th><th>Sandbox</th><th>Action</th></tr></thead>
          <tbody>{items.map((o) => <tr key={o.id}><td>{o.provider?.code}</td><td>{o.code}</td><td>{o.name}</td><td>{o.offer_type}</td><td>{o.amount_htg}</td><td>{o.is_active ? "Oui" : "Non"}</td><td>{o.is_sandbox ? "Oui" : "Non"}</td><td><button className="btn btn-outline" style={{padding:".35rem .6rem",fontSize:".8rem"}} onClick={() => void toggle(o)}>{o.is_active ? "Désactiver" : "Activer"}</button></td></tr>)}</tbody>
        </table>
      </div></div>
    </div>
  );
}
