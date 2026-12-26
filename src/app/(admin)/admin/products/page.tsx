"use client";
import { useEffect, useState } from "react";

type ProductRow = { id: string; code: string; name: string; category?: string; product_type: string; min_amount: number; max_amount: number; fee_type: string; fee_value: number; is_active: boolean };

const empty = { code: "", name: "", description: "", category: "personal", product_type: "emergency", min_amount: 100, max_amount: 1000, min_term_days: 7, max_term_days: 30, fee_type: "flat", fee_value: 0, is_active: true };

export default function AdminProductsPage() {
  const [items, setItems] = useState<ProductRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  async function load() {
    const res = await fetch("/api/core/admin/products");
    const json = (await res.json()) as { products?: ProductRow[]; error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else setItems(json.products || []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(null); setMsg(null);
    const res = await fetch("/api/core/admin/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const json = (await res.json()) as { error?: string };
    setSaving(false);
    if (!res.ok) { setError(json.error || "Erreur"); return; }
    setMsg("Produit créé.");
    setForm(empty);
    await load();
  }

  async function toggle(p: ProductRow) {
    setError(null); setMsg(null);
    const res = await fetch("/api/core/admin/products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, is_active: !p.is_active }) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) { setError(json.error || "Erreur"); return; }
    await load();
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card">
        <h1 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: ".25rem" }}>Produits de crédit</h1>
        <p className="muted">Le super admin peut créer et activer/désactiver les produits. Les données seed ne sont qu’un point de départ.</p>
      </div>
      {msg && <div className="card" style={{ borderColor: "#86efac", color: "#166534" }}>{msg}</div>}
      {error && <div className="card" style={{ borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}

      <div className="card">
        <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Nouveau produit</h2>
        <form onSubmit={create} style={{ display: "grid", gap: ".75rem" }}>
          <div className="grid grid-3">
            <label className="label">Code<input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="EX: CASH_30D" required /></label>
            <label className="label">Nom<input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
            <label className="label">Catégorie<input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="personal / business" /></label>
          </div>
          <div className="grid grid-3">
            <label className="label">Type produit<input className="input" value={form.product_type} onChange={(e) => setForm({ ...form, product_type: e.target.value })} placeholder="emergency / commercial..." /></label>
            <label className="label">Montant min (HTG)<input className="input" type="number" value={form.min_amount} onChange={(e) => setForm({ ...form, min_amount: Number(e.target.value) })} /></label>
            <label className="label">Montant max (HTG)<input className="input" type="number" value={form.max_amount} onChange={(e) => setForm({ ...form, max_amount: Number(e.target.value) })} /></label>
          </div>
          <div className="grid grid-3">
            <label className="label">Durée min (jours)<input className="input" type="number" value={form.min_term_days} onChange={(e) => setForm({ ...form, min_term_days: Number(e.target.value) })} /></label>
            <label className="label">Durée max (jours)<input className="input" type="number" value={form.max_term_days} onChange={(e) => setForm({ ...form, max_term_days: Number(e.target.value) })} /></label>
            <label className="label">Frais
              <div style={{ display: "flex", gap: ".5rem" }}>
                <select className="input" value={form.fee_type} onChange={(e) => setForm({ ...form, fee_type: e.target.value })}>
                  <option value="flat">Fixe (HTG)</option>
                  <option value="percent">%</option>
                </select>
                <input className="input" type="number" value={form.fee_value} onChange={(e) => setForm({ ...form, fee_value: Number(e.target.value) })} />
              </div>
            </label>
          </div>
          <div style={{ display: "flex", gap: ".75rem", alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ display: "flex", gap: ".5rem", alignItems: "center", fontSize: ".9rem" }}>
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Actif
            </label>
            <button className="btn btn-primary" disabled={saving}>{saving ? "Enregistrement..." : "Créer le produit"}</button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Produits existants</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="table"><thead><tr><th>Code</th><th>Nom</th><th>Catégorie</th><th>Min/Max</th><th>Frais</th><th>Actif</th><th>Action</th></tr></thead>
            <tbody>{items.map((p) => (
              <tr key={p.id}>
                <td>{p.code}</td><td>{p.name}</td><td>{p.category || p.product_type}</td><td>{p.min_amount}-{p.max_amount}</td><td>{p.fee_type} {p.fee_value}</td><td>{p.is_active ? "Oui" : "Non"}</td>
                <td><button className="btn btn-outline" style={{ padding: ".35rem .6rem", fontSize: ".8rem" }} onClick={() => void toggle(p)}>{p.is_active ? "Désactiver" : "Activer"}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
