"use client";
import { useCallback, useEffect, useState } from "react";
import { StatCard, Card, StatusBadge } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { formatHTG } from "@/lib/domain/money";

function makeIdempotencyKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface Overview {
  stats: {
    totalClients: number; activeClients: number; pendingApplications: number;
    activeLoans: number; totalDisbursed: number; totalRepaid: number;
    ledgerDebit: number; ledgerCredit: number; realFundsAvailable: number;
  };
  applications: Array<{
    id: string; user_id: string; amount: number; total_repayable: number;
    status: string; created_at: string; decision_reason: string | null;
    profiles?: { full_name: string | null; email: string | null } | null;
    credit_products?: { name: string } | null;
  }>;
  loans: Array<{
    id: string; status: string; principal_amount: number; total_due: number;
    outstanding_amount: number; user_id: string;
    credit_products?: { name: string } | null;
  }>;
  journals: Array<{ id: string; description: string; created_at: string; idempotency_key: string | null }>;
  ledgerEntries: Array<{
    id: string; journal_id: string; debit: number; credit: number; memo: string | null; created_at: string;
    ledger_accounts?: { code: string; name: string } | null;
  }>;
  auditLogs: Array<{ id: string; action: string; entity_type: string; created_at: string }>;
  riskEvents: Array<{ id: string; event_type: string; severity: string; message: string; created_at: string }>;
}

export default function AdminPage() {
  const { session, loading, hasPermission } = useSession();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reasonById, setReasonById] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const d = await apiFetch<Overview>("/api/admin/overview");
    setData(d);
  }, []);

  const canRead = Boolean(session && (session.roles.includes("admin") || session.permissions.includes("reports.read")));
  useEffect(() => {
    if (!canRead) return;
    (async () => {
      try { await load(); } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    })();
  }, [canRead, load]);

  async function decide(applicationId: string, decision: "APPROVE" | "REJECT") {
    setBusy(true); setError("");
    try {
      await apiFetch("/api/admin/applications", "POST", {
        applicationId, decision,
        reason: reasonById[applicationId] || `Revue humaine (${decision === "APPROVE" ? "approbation" : "refus"}) — dossier conforme aux règles.`,
      });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(false); }
  }

  async function disburse(loanId: string) {
    setBusy(true); setError("");
    try {
      await apiFetch("/api/admin/disburse", "POST", {
        loanId, idempotencyKey: makeIdempotencyKey("disb"),
      });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(false); }
  }

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired title="Accès back-office réservé"/>;
  if (!hasPermission("reports.read")) return <div className="card" style={{padding:'1.25rem'}}>Accès refusé : permission <code>reports.read</code> requise.</div>;
  if (error) return <p className="badge red">{error}</p>;
  if (!data) return <p className="muted">Chargement des données...</p>;

  const s = data.stats;
  const pending = data.applications.filter(a => ["submitted", "under_review"].includes(a.status));
  const acceptedLoans = data.loans.filter(l => l.status === "ACCEPTED");

  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:'.6rem'}}>
        <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Back-office</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Administration, analyse de crédit et grand livre (données réelles Supabase, mode sandbox).</p></div>
        <span className="badge amber">Révision humaine • séparation des tâches</span>
      </div>

      <div className="grid grid-3">
        <StatCard label="Clients" value={String(s.totalClients)} hint={`${s.activeClients} actifs`}/>
        <StatCard label="Demandes en attente" value={String(s.pendingApplications)}/>
        <StatCard label="Prêts actifs" value={String(s.activeLoans)}/>
        <StatCard label="Capital décaissé" value={formatHTG(s.totalDisbursed)}/>
        <StatCard label="Capital remboursé" value={formatHTG(s.totalRepaid)}/>
        <StatCard label="Fonds réellement disponibles" value={formatHTG(s.realFundsAvailable)} hint="Aucun fonds réel en mode sandbox"/>
        <StatCard label="Grand livre — débit" value={formatHTG(s.ledgerDebit)}/>
        <StatCard label="Grand livre — crédit" value={formatHTG(s.ledgerCredit)} hint={s.ledgerDebit === s.ledgerCredit ? "Équilibré" : "DÉSÉQUILIBRÉ"}/>
      </div>

      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Demandes à examiner</h2>
        {pending.length === 0 ? <p className="muted">Aucune demande en attente.</p> :
          <div style={{display:'grid', gap:'.8rem'}}>{pending.map(a => (
            <div key={a.id} style={{border:'1px solid var(--border)', borderRadius:10, padding:'.9rem', display:'grid', gap:'.6rem'}}>
              <div style={{display:'flex', justifyContent:'space-between', gap:'.5rem', flexWrap:'wrap'}}>
                <div><strong>{a.profiles?.full_name ?? (a.user_id ?? "").slice(0,8)}</strong> <span className="muted" style={{fontSize:'.84rem'}}>{a.profiles?.email ?? ""} • {a.credit_products?.name ?? ""}</span></div>
                <StatusBadge status={(a.status ?? "").toUpperCase()}/>
              </div>
              <div className="muted" style={{fontSize:'.88rem'}}>Capital {formatHTG(a.amount)} • Total dû {formatHTG(a.total_repayable)} • {(a.created_at ?? "").slice(0,10)}</div>
              {hasPermission("loans.approve") && <div style={{display:'flex', gap:'.5rem', flexWrap:'wrap'}}>
                <input className="input" style={{flex:'1 1 260px'}} placeholder="Motif de la décision (journalisé)" value={reasonById[a.id] ?? ""} onChange={e=>setReasonById({...reasonById, [a.id]: e.target.value})}/>
                <button className="btn btn-primary" disabled={busy} onClick={()=>decide(a.id, "APPROVE")}>Approuver</button>
                <button className="btn btn-outline" disabled={busy} onClick={()=>decide(a.id, "REJECT")}>Refuser</button>
              </div>}
            </div>
          ))}</div>}
      </div></Card>

      {acceptedLoans.length > 0 && <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Prêts acceptés — décaissement sandbox</h2>
        <div style={{display:'grid', gap:'.6rem'}}>{acceptedLoans.map(l => (
          <div key={l.id} style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:'.6rem', flexWrap:'wrap'}}>
            <div><strong>{(l.user_id ?? "").slice(0,8)}</strong> — {formatHTG(l.principal_amount)} • {l.credit_products?.name ?? ""}</div>
            {hasPermission("loans.disburse") ?
              <button className="btn btn-primary" disabled={busy} onClick={()=>disburse(l.id)}>Décaisser (sandbox)</button> :
              <span className="muted" style={{fontSize:'.84rem'}}>Permission loans.disburse requise</span>}
          </div>
        ))}</div>
      </div></Card>}

      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Grand livre (partie double)</h2>
        <p className="muted" style={{fontSize:'.86rem', margin:'0 0 .8rem'}}>Chaque journal est équilibré : total débit = total crédit. Écritures validées immuables.</p>
        <table className="table"><thead><tr><th>Journal</th><th>Date</th><th>Compte</th><th>Débit</th><th>Crédit</th><th>Memo</th></tr></thead><tbody>
          {data.ledgerEntries.map(e=>(
            <tr key={e.id}><td>{(e.journal_id ?? "").slice(0,8)}</td><td>{(e.created_at ?? "").slice(0,10)}</td><td>{e.ledger_accounts?.code ?? "—"}</td><td>{e.debit ? formatHTG(e.debit) : '—'}</td><td>{e.credit ? formatHTG(e.credit) : '—'}</td><td className="muted">{e.memo}</td></tr>
          ))}
        </tbody></table>
      </div></Card>

      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Journal d&apos;audit & alertes de risque</h2>
        <div className="grid grid-2">
          <div><strong style={{fontSize:'.9rem'}}>Audit</strong><ul style={{fontSize:'.85rem', paddingLeft:'1.1rem'}}>
            {data.auditLogs.map(a=><li key={a.id}>{a.action} — {a.entity_type} ({(a.created_at ?? "").slice(0,16).replace("T"," ")})</li>)}
          </ul></div>
          <div><strong style={{fontSize:'.9rem'}}>Risques</strong><ul style={{fontSize:'.85rem', paddingLeft:'1.1rem'}}>
            {data.riskEvents.map(r=><li key={r.id}>[{r.severity}] {r.event_type}: {r.message}</li>)}
          </ul></div>
        </div>
      </div></Card>
    </div>
  );
}


