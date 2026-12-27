"use client";
import { useEffect, useState } from "react";

type Score = { score: number; level: number; risk_level: string; reasons?: string[] | Record<string, unknown>; model_version?: string; calculated_at?: string };
type Level = { level: number; label_fr: string; min_score: number; max_score: number; max_amount_htg: number; color: string };
type Review = { id: string; status: string; reason: string; created_at?: string };
type ScorePayload = { score: Score | null; levels: Level[]; reviews: Review[] };

export default function ScorePage() {
  const [data, setData] = useState<ScorePayload | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/core/scores");
    const json = (await res.json()) as ScorePayload & { error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else setData({ score: json.score ?? null, levels: json.levels ?? [], reviews: json.reviews ?? [] });
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault(); setMsg(null); setError(null);
    const res = await fetch("/api/core/scores/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else { setMsg("Demande de révision envoyée."); setReason(""); await load(); }
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card">
        <h1 style={{ fontSize: "1.6rem", fontWeight: 800 }}>KREDO Score</h1>
        <p className="muted">Score explicable, traçable, non discriminatoire. Il ne constitue jamais la seule base d&apos;approbation.</p>
      </div>
      {msg && <div className="card" style={{ borderColor: "#86efac", color: "#166534" }}>{msg}</div>}
      {error && <div className="card" style={{ borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}
      <div className="grid grid-2" style={{ gap: "1rem" }}>
        <div className="card">
          <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Mon score actuel</h2>
          {!data ? <p className="muted">Chargement...</p> : data.score ? (
            <div>
              <div style={{ fontSize: "2rem", fontWeight: 800, color: "var(--brand)" }}>{data.score.score} <span style={{ fontSize: "1rem" }}>/ 100</span></div>
              <p><strong>Niveau:</strong> Niveau {data.score.level} · <strong>Risque:</strong> {data.score.risk_level}</p>
              <p className="muted" style={{ fontSize: ".85rem" }}>Modèle: {data.score.model_version || "v1"} · {data.score.calculated_at?.slice(0, 19).replace("T", " ")}</p>
              <div style={{ marginTop: ".75rem" }}>
                <strong>Raisons / explication</strong>
                <ul style={{ marginTop: ".35rem", paddingLeft: "1.1rem" }}>
                  {Array.isArray(data.score.reasons) ? data.score.reasons.map((r, i) => <li key={i} className="muted" style={{ fontSize: ".9rem" }}>{String(r)}</li>) : <li className="muted" style={{ fontSize: ".9rem" }}>{JSON.stringify(data.score.reasons ?? {})}</li>}
                </ul>
              </div>
            </div>
          ) : <p className="muted">Aucun score calculé pour le moment.</p>}
        </div>
        <div className="card">
          <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Niveaux (5)</h2>
          <div style={{ display: "grid", gap: ".5rem" }}>
            {(data?.levels || []).map((l) => (
              <div key={l.level} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: ".6rem .75rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><strong>Niveau {l.level} — {l.label_fr}</strong><span className="muted">{l.min_score}-{l.max_score}</span></div>
                <div className="muted" style={{ fontSize: ".85rem" }}>Limite max: {l.max_amount_htg} HTG</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="card">
        <h2 style={{ fontWeight: 700, marginBottom: ".75rem" }}>Demander une révision humaine</h2>
        <form onSubmit={submitReview} style={{ display: "grid", gap: ".6rem", maxWidth: 700 }}>
          <textarea className="input" rows={4} placeholder="Expliquez pourquoi vous demandez une révision (minimum 10 caractères)..." value={reason} onChange={(e) => setReason(e.target.value)} required />
          <button className="btn btn-primary" style={{ width: "fit-content" }}>Envoyer la demande</button>
        </form>
        <div style={{ marginTop: "1rem" }}>
          {(data?.reviews || []).map((r) => <div key={r.id} className="muted" style={{ fontSize: ".85rem", padding: ".25rem 0" }}>{r.created_at?.slice(0, 10)} · {r.status} · {r.reason}</div>)}
        </div>
      </div>
    </div>
  );
}
