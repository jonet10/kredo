"use client";
import { useEffect, useState } from "react";

type ScoreRow = { id: string; user_id: string; score: number; grade: string; risk_level: string; calculated_at: string; profile?: { full_name?: string } };
type ReviewRow = { id: string; user_id: string; status: string; reason: string; created_at: string; profile?: { full_name?: string } };

export default function AdminScoresPage() {
  const [data, setData] = useState<{ scores: ScoreRow[]; reviews: ReviewRow[] }>({ scores: [], reviews: [] });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/core/admin/scores").then(r => r.json()).then((j) => {
      if (!active) return;
      if (j.error) setError(j.error); else setData({ scores: (j.scores || []) as ScoreRow[], reviews: (j.reviews || []) as ReviewRow[] });
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Erreur"); });
    return () => { active = false; };
  }, []);
  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card">
        <h1 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: ".75rem" }}>Scores</h1>
        {error && <p style={{ color: "#991b1b" }}>{error}</p>}
        <div style={{ overflowX: "auto" }}>
          <table className="table"><thead><tr><th>Utilisateur</th><th>Score</th><th>Grade</th><th>Risque</th><th>Date</th></tr></thead>
            <tbody>{data.scores.map((s) => <tr key={s.id}><td>{s.profile?.full_name || s.user_id}</td><td>{s.score}</td><td>{s.grade}</td><td>{s.risk_level}</td><td>{s.calculated_at?.slice(0, 10)}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Demandes de révision</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="table"><thead><tr><th>Utilisateur</th><th>Statut</th><th>Raison</th><th>Date</th></tr></thead>
            <tbody>{data.reviews.map((r) => <tr key={r.id}><td>{r.profile?.full_name || r.user_id}</td><td>{r.status}</td><td>{r.reason}</td><td>{r.created_at?.slice(0, 10)}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
