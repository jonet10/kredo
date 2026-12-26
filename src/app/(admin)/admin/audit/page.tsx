"use client";
import { useEffect, useState } from "react";

type AuditRow = { id: string; created_at: string; action: string; entity_type: string; actor_id: string | null };

export default function AdminAuditPage() {
  const [items, setItems] = useState<AuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/core/admin/audit?limit=100").then(r => r.json()).then((j) => {
      if (!active) return;
      if (j.error) setError(j.error); else setItems((j.logs || []) as AuditRow[]);
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Erreur"); });
    return () => { active = false; };
  }, []);
  return (
    <div className="card">
      <h1 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: ".75rem" }}>Audit</h1>
      {error && <p style={{ color: "#991b1b" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table className="table"><thead><tr><th>Date</th><th>Action</th><th>Entité</th><th>Acteur</th></tr></thead>
          <tbody>{items.map((l) => <tr key={l.id}><td style={{ fontSize: ".8rem" }}>{l.created_at?.slice(0, 19).replace("T", " ")}</td><td>{l.action}</td><td>{l.entity_type}</td><td style={{ fontSize: ".8rem" }}>{l.actor_id || "—"}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
