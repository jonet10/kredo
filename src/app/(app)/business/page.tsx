"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type Company = { id: string; name: string; status: string; kyc_status: string; city?: string; sector?: string; role?: string };

export default function BusinessPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", sector: "", city: "", department: "", phone: "", email: "" });
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/core/business/companies");
    const json = (await res.json()) as { companies?: Company[]; error?: string };
    if (!res.ok) setError(json.error || "Erreur");
    else setCompanies(json.companies || []);
    setLoading(false);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setError(null);
    const res = await fetch("/api/core/business/companies", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, idempotencyKey: crypto.randomUUID() }),
    });
    const json = (await res.json()) as { error?: string };
    setSaving(false);
    if (!res.ok) return setError(json.error || "Erreur");
    setForm({ name: "", sector: "", city: "", department: "", phone: "", email: "" });
    await load();
  }

  return (
    <div>
      <h1 style={{ fontSize: "1.6rem", fontWeight: 800, marginBottom: ".25rem" }}>KREDO Business</h1>
      <p className="muted" style={{ marginBottom: "1rem" }}>Financement professionnel (sandbox). Séparation stricte personnel / entreprise.</p>
      {error && <div className="card" style={{ marginBottom: "1rem", borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}
      <div className="grid grid-2" style={{ gap: "1rem" }}>
        <div className="card">
          <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Mes entreprises</h2>
          {loading ? <p className="muted">Chargement...</p> : companies.length === 0 ? <p className="muted">Aucune entreprise.</p> : (
            <div style={{ display: "grid", gap: ".6rem" }}>
              {companies.map((c) => (
                <Link key={c.id} href={`/business/${c.id}`} className="card" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem", flexWrap: "wrap" }}>
                    <strong>{c.name}</strong>
                    <span className="badge">{c.status}</span>
                  </div>
                  <div className="muted" style={{ fontSize: ".85rem" }}>{c.sector || "Secteur"} · {c.city || "Ville"} · KYC: {c.kyc_status}</div>
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Créer un profil entreprise</h2>
          <form onSubmit={create} style={{ display: "grid", gap: ".6rem" }}>
            <input className="input" placeholder="Raison sociale" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <input className="input" placeholder="Secteur" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} />
            <input className="input" placeholder="Ville" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <input className="input" placeholder="Département" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            <input className="input" placeholder="Téléphone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className="input" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <button className="btn btn-primary" disabled={saving}>{saving ? "Création..." : "Créer (sandbox)"}</button>
          </form>
        </div>
      </div>
    </div>
  );
}
