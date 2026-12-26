"use client";
import { useEffect, useState } from "react";

type CompanyRow = { id: string; name: string; status: string; kyc_status: string; credit_limit_max: number; outstanding_amount: number };

export default function AdminCompaniesPage() {
  const [items, setItems] = useState<CompanyRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/core/admin/companies").then(r => r.json()).then((j) => {
      if (!active) return;
      if (j.error) setError(j.error); else setItems((j.companies || []) as CompanyRow[]);
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Erreur"); });
    return () => { active = false; };
  }, []);
  return (
    <div className="card">
      <h1 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: ".75rem" }}>Entreprises</h1>
      {error && <p style={{ color: "#991b1b" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table className="table"><thead><tr><th>Nom</th><th>Statut</th><th>KYC</th><th>Limite</th><th>Encours</th></tr></thead>
          <tbody>{items.map((c) => <tr key={c.id}><td>{c.name}</td><td>{c.status}</td><td>{c.kyc_status}</td><td>{c.credit_limit_max}</td><td>{c.outstanding_amount}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
