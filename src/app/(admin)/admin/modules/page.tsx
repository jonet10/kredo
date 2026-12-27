"use client";
import { useEffect, useState } from "react";

type ModuleRow = { code: string; name_fr: string; status: string; required_flags?: string[] };

const STATUSES = ["active", "sandbox", "unavailable", "coming_soon"];

export default function AdminModulesPage() {
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/core/admin/modules");
    const json = (await res.json()) as { modules?: ModuleRow[]; error?: string };
    if (!res.ok) setError(json.error || "Erreur"); else setModules(json.modules || []);
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function updateStatus(code: string, status: string) {
    setError(null); setMsg(null);
    const res = await fetch("/api/core/admin/modules", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, status }) });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) { setError(json.error || "Erreur"); return; }
    setMsg(`Module ${code} mis à jour.`);
    await load();
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div className="card">
        <h1 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: ".25rem" }}>Modules KREDO</h1>
        <p className="muted">Le super admin peut activer, mettre en sandbox ou désactiver un module (sans P2P).</p>
      </div>
      {msg && <div className="card" style={{ borderColor: "#86efac", color: "#166534" }}>{msg}</div>}
      {error && <div className="card" style={{ borderColor: "#fca5a5", color: "#991b1b" }}>{error}</div>}
      <div className="card">
        <div style={{ overflowX: "auto" }}>
          <table className="table"><thead><tr><th>Code</th><th>Nom</th><th>Statut</th><th>Flags requis</th><th>Changer statut</th></tr></thead>
            <tbody>{modules.map((m) => (
              <tr key={m.code}>
                <td>{m.code}</td><td>{m.name_fr}</td><td><span className="badge">{m.status}</span></td><td style={{fontSize:".8rem"}}>{(m.required_flags || []).join(", ") || "—"}</td>
                <td>
                  <select className="input" value={m.status} onChange={(e) => void updateStatus(m.code, e.target.value)} style={{ minWidth: 160 }}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
