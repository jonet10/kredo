"use client";
import { useEffect, useState } from "react";

type DisputeRow = { id: string; user_id: string; entity_type: string; status: string; reason: string; created_at: string; profile?: { full_name?: string } };

export default function AdminDisputesPage() {
  const [items, setItems] = useState<DisputeRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/core/admin/disputes").then(r => r.json()).then((j) => {
      if (!active) return;
      if (j.error) setError(j.error); else setItems((j.disputes || []) as DisputeRow[]);
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Erreur"); });
    return () => { active = false; };
  }, []);
  return (
    <div className="card">
      <h1 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: ".75rem" }}>Litiges</h1>
      {error && <p style={{ color: "#991b1b" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table className="table"><thead><tr><th>Utilisateur</th><th>Type</th><th>Statut</th><th>Raison</th><th>Date</th></tr></thead>
          <tbody>{items.map((d) => <tr key={d.id}><td>{d.profile?.full_name || d.user_id}</td><td>{d.entity_type}</td><td>{d.status}</td><td>{d.reason}</td><td>{d.created_at?.slice(0, 10)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
