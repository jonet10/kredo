"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

type Member = { id: string; user_id: string; role: string; is_active: boolean };
type Kyc = { id: string; document_type: string; status: string; created_at?: string };
type Fin = { id: string; fiscal_year: number; monthly_revenue: number; monthly_expenses: number };
type Company = { name: string; status: string; kyc_status: string; credit_limit_max: number; outstanding_amount: number; sector?: string; city?: string; department?: string };
type Payload = { company: Company; members: Member[]; kyc: Kyc[]; financials: Fin[] };

export default function BusinessDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [kyc, setKyc] = useState({ documentType: "registration_certificate", documentNumber: "", beneficialOwnerName: "", beneficialOwnerId: "", notes: "" });
  const [fin, setFin] = useState({ monthlyRevenue: 0, monthlyExpenses: 0, inventoryValue: 0, employeesCount: 0, declaredCapacity: 0, notes: "" });

  async function load() {
    if (!id) return;
    const res = await fetch(`/api/core/business/companies/${id}`);
    const json = (await res.json()) as Payload & { error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else setData(json as Payload);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [id]);

  async function submitKyc(e: React.FormEvent) {
    e.preventDefault(); setMsg(null); setError(null);
    const res = await fetch(`/api/core/business/companies/${id}/kyc`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(kyc) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else { setMsg("KYC entreprise soumis."); await load(); }
  }
  async function saveFinancials(e: React.FormEvent) {
    e.preventDefault(); setMsg(null); setError(null);
    const res = await fetch(`/api/core/business/companies/${id}/financials`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fin) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else { setMsg("Données financières enregistrées."); await load(); }
  }

  if (!data) return <div className="card"><p className="muted">Chargement...</p>{error && <p style={{color:"#991b1b"}}>{error}</p>}</div>;
  const c = data.company;
  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card">
        <h1 style={{ fontSize: "1.5rem", fontWeight: 800 }}>{c.name}</h1>
        <p className="muted">Statut: {c.status} · KYC: {c.kyc_status} · Limite: {c.credit_limit_max} HTG · Encours: {c.outstanding_amount} HTG</p>
        <p className="muted" style={{ fontSize: ".85rem" }}>{c.sector || "—"} · {c.city || "—"} {c.department || ""}</p>
      </div>
      {msg && <div className="card" style={{ borderColor: "#86efac", color: "#166534" }}>{msg}</div>}
      {error && <div className="card" style={{ borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}
      <div className="grid grid-2" style={{ gap: "1rem" }}>
        <div className="card">
          <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>KYC entreprise</h2>
          <form onSubmit={submitKyc} style={{ display: "grid", gap: ".6rem" }}>
            <select className="input" value={kyc.documentType} onChange={(e) => setKyc({ ...kyc, documentType: e.target.value })}>
              <option value="registration_certificate">Certificat d&apos;enregistrement</option>
              <option value="tax_id">Numéro fiscal</option>
              <option value="trade_license">Licence commerciale</option>
              <option value="other">Autre</option>
            </select>
            <input className="input" placeholder="Numéro document" value={kyc.documentNumber} onChange={(e) => setKyc({ ...kyc, documentNumber: e.target.value })} required />
            <input className="input" placeholder="Nom bénéficiaire effectif" value={kyc.beneficialOwnerName} onChange={(e) => setKyc({ ...kyc, beneficialOwnerName: e.target.value })} required />
            <input className="input" placeholder="ID bénéficiaire (optionnel)" value={kyc.beneficialOwnerId} onChange={(e) => setKyc({ ...kyc, beneficialOwnerId: e.target.value })} />
            <button className="btn btn-primary">Soumettre KYC</button>
          </form>
          <div style={{ marginTop: "1rem" }}>
            {(data.kyc || []).map((k) => <div key={k.id} className="muted" style={{ fontSize: ".85rem" }}>{k.document_type} · {k.status} · {k.created_at?.slice(0,10)}</div>)}
          </div>
        </div>
        <div className="card">
          <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Dossier financier</h2>
          <form onSubmit={saveFinancials} style={{ display: "grid", gap: ".6rem" }}>
            <label className="muted" style={{fontSize:".85rem"}}>Revenus mensuels (HTG)<input className="input" type="number" value={fin.monthlyRevenue} onChange={(e) => setFin({ ...fin, monthlyRevenue: Number(e.target.value) })} /></label>
            <label className="muted" style={{fontSize:".85rem"}}>Dépenses mensuelles (HTG)<input className="input" type="number" value={fin.monthlyExpenses} onChange={(e) => setFin({ ...fin, monthlyExpenses: Number(e.target.value) })} /></label>
            <label className="muted" style={{fontSize:".85rem"}}>Valeur stock (HTG)<input className="input" type="number" value={fin.inventoryValue} onChange={(e) => setFin({ ...fin, inventoryValue: Number(e.target.value) })} /></label>
            <label className="muted" style={{fontSize:".85rem"}}>Employés<input className="input" type="number" value={fin.employeesCount} onChange={(e) => setFin({ ...fin, employeesCount: Number(e.target.value) })} /></label>
            <button className="btn btn-outline">Enregistrer</button>
          </form>
          <div style={{ marginTop: "1rem" }}>
            {(data.financials || []).map((f) => <div key={f.id} className="muted" style={{ fontSize: ".85rem" }}>Année {f.fiscal_year}: revenus {f.monthly_revenue} / dépenses {f.monthly_expenses}</div>)}
          </div>
        </div>
      </div>
      <div className="card">
        <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Membres</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="table"><thead><tr><th>Utilisateur</th><th>Rôle</th><th>Actif</th></tr></thead>
            <tbody>{(data.members || []).map((m) => <tr key={m.id}><td style={{fontSize:".8rem"}}>{m.user_id}</td><td>{m.role}</td><td>{String(m.is_active)}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
