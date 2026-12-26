"use client";
import { useEffect, useState } from "react";

type ModuleRow = { code: string; name_fr: string; status: string; sandbox_only: boolean };

export default function AdminModulesPage() {
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/core/admin/modules").then(r => r.json()).then((j) => {
      if (!active) return;
      if (j.error) setError(j.error); else setModules((j.modules || []) as ModuleRow[]);
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Erreur"); });
    return () => { active = false; };
  }, []);
  return (
    <div className="card">
      <h1 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: ".75rem" }}>Modules KREDO</h1>
      {error && <p style={{ color: "#991b1b" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table className="table"><thead><tr><th>Code</th><th>Nom</th><th>Statut</th><th>Sandbox</th></tr></thead>
          <tbody>{modules.map((m) => <tr key={m.code}><td>{m.code}</td><td>{m.name_fr}</td><td><span className="badge">{m.status}</span></td><td>{String(m.sandbox_only)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
