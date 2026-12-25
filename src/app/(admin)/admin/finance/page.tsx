"use client";
import { useCallback, useEffect, useState } from "react";
import { Card, StatCard } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { formatHTG } from "@/lib/domain/money";

interface Overview {
  stats: { ledgerDebit: number; ledgerCredit: number; totalDisbursed: number; totalRepaid: number; realFundsAvailable: number };
  journals: Array<{ id: string; description: string; created_at: string; idempotency_key: string | null }>;
  ledgerEntries: Array<{
    id: string; journal_id: string; debit: number; credit: number; memo: string | null;
    ledger_accounts?: { code: string; name: string } | null;
  }>;
}

export default function AdminFinancePage() {
  const { session, loading, hasPermission } = useSession();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => setData(await apiFetch<Overview>("/api/admin/overview")), []);
  const canRead = Boolean(session && (session.roles.includes("admin") || session.permissions.includes("ledger.read")));
  useEffect(() => {
    if (!canRead) return;
    (async () => {
      try { await load(); } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    })();
  }, [canRead, load]);

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired title="Accès finance réservé"/>;
  if (!hasPermission("ledger.read")) return <div className="card" style={{padding:'1.25rem'}}>Accès refusé : permission <code>ledger.read</code> requise.</div>;
  if (error) return <p className="badge red">{error}</p>;
  if (!data) return <p className="muted">Chargement...</p>;

  const s = data.stats;
  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:'.6rem'}}>
        <h1 style={{margin:0, fontSize:'1.8rem'}}>Finance & grand livre</h1>
        <a href="/api/reports/export" className="btn btn-outline">Export CSV du grand livre</a>
      </div>
      <div className="grid grid-3">
        <StatCard label="Capital décaissé" value={formatHTG(s.totalDisbursed)}/>
        <StatCard label="Capital remboursé" value={formatHTG(s.totalRepaid)}/>
        <StatCard label="Fonds réellement disponibles" value={formatHTG(s.realFundsAvailable)} hint="Aucun fonds réel en mode sandbox"/>
      </div>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .5rem', fontSize:'1.15rem'}}>Écritures du grand livre</h2>
        <p className="muted" style={{fontSize:'.86rem'}}>Total débit: <strong>{formatHTG(s.ledgerDebit)}</strong> • Total crédit: <strong>{formatHTG(s.ledgerCredit)}</strong> • {s.ledgerDebit===s.ledgerCredit ? 'Équilibré' : 'DÉSÉQUILIBRÉ'}</p>
        <table className="table"><thead><tr><th>Journal</th><th>Compte</th><th>Débit</th><th>Crédit</th><th>Memo</th></tr></thead><tbody>
          {data.ledgerEntries.map(e=>(<tr key={e.id}><td>{e.journal_id.slice(0,8)}</td><td>{e.ledger_accounts?.code ?? "—"}</td><td>{e.debit?formatHTG(e.debit):'—'}</td><td>{e.credit?formatHTG(e.credit):'—'}</td><td className="muted">{e.memo}</td></tr>))}
        </tbody></table>
      </div></Card>
    </div>
  );
}
