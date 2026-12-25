"use client";
import { useCallback, useEffect, useState } from "react";
import { Card, StatusBadge } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { formatHTG } from "@/lib/domain/money";

interface PaymentRow { reference: string; amount: number; status: string; received_at: string | null; external_reference: string | null }
interface LoanRow {
  id: string; status: string; principal_amount: number; fee_amount: number; total_due: number;
  total_paid: number; outstanding_amount: number; due_date: string | null; created_at: string;
  credit_products?: { name: string } | null;
  loan_payments?: PaymentRow[];
}

export default function LoansPage() {
  const { session, loading } = useSession();
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await apiFetch<{ loans: LoanRow[] }>("/api/loans");
    setLoans(d.loans ?? []);
  }, []);

  useEffect(() => {
    if (!session) return;
    (async () => {
      try { await load(); } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    })();
  }, [session, load]);

  async function accept(loanId: string) {
    setBusy(true); setError("");
    try { await apiFetch("/api/loans/accept", "POST", { loanId, accepted: true }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(false); }
  }

  async function repay(loanId: string, amount: number) {
    setBusy(true); setError("");
    try {
      const r = await apiFetch<{ reference: string }>("/api/loans/repay", "POST", {
        loanId, amount,
        idempotencyKey: `pay-${Date.now()}-${Math.random().toString(36).slice(2,10)}`,
        reconciliationReference: `SANDBOX-${Date.now()}`,
      });
      setReceipt(r.reference);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(false); }
  }

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;

  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Mes prêts & échéancier</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Données réelles en base, opérations en sandbox sans fonds réels.</p></div>
      {error && <p className="badge red" style={{margin:0}}>{error}</p>}
      {receipt && <div className="card" style={{padding:'1rem', borderLeft:'4px solid var(--brand)'}}>
        <strong>Reçu sandbox</strong> — Référence: {receipt}. Aucun paiement réel confirmé.
      </div>}
      {loans.length === 0 && <Card><div style={{padding:'1.25rem'}} className="muted">Aucun prêt enregistré pour le moment. <a href="/apply">Faire une demande</a></div></Card>}
      {loans.map(loan => (
        <Card key={loan.id}><div style={{padding:'1.25rem', display:'grid', gap:'.85rem'}}>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:'.5rem', flexWrap:'wrap'}}>
            <div><strong>{loan.credit_products?.name ?? "Microcrédit"}</strong><div className="muted" style={{fontSize:'.84rem'}}>Réf. {loan.id.slice(0,8)} • Créé le {loan.created_at.slice(0,10)}</div></div>
            <StatusBadge status={loan.status}/>
          </div>
          <div className="grid grid-3" style={{gap:'.6rem'}}>
            <div><div className="muted" style={{fontSize:'.8rem'}}>Capital</div><strong>{formatHTG(loan.principal_amount)}</strong></div>
            <div><div className="muted" style={{fontSize:'.8rem'}}>Total dû</div><strong>{formatHTG(loan.total_due)}</strong></div>
            <div><div className="muted" style={{fontSize:'.8rem'}}>Reste dû</div><strong style={{color:'var(--brand)'}}>{formatHTG(loan.outstanding_amount)}</strong></div>
          </div>
          <div className="muted" style={{fontSize:'.86rem'}}>Échéance: {loan.due_date ?? "—"} • Déjà remboursé: {formatHTG(loan.total_paid)}</div>
          {loan.status === "APPROVED" && <div style={{display:'flex', gap:'.6rem', alignItems:'center', flexWrap:'wrap'}}>
            <button className="btn btn-primary" disabled={busy} onClick={()=>accept(loan.id)}>Accepter explicitement les conditions</button>
            <span className="muted" style={{fontSize:'.82rem'}}>Le décaissement sandbox sera effectué par le gestionnaire financier après acceptation.</span>
          </div>}
          {["DISBURSED","ACTIVE","PARTIALLY_REPAID","OVERDUE","DEFAULTED"].includes(loan.status) && loan.outstanding_amount > 0 &&
            <div style={{display:'flex', gap:'.6rem', flexWrap:'wrap', alignItems:'center'}}>
              <button className="btn btn-primary" disabled={busy} onClick={()=>repay(loan.id, loan.outstanding_amount)}>Rembourser le solde ({formatHTG(loan.outstanding_amount)})</button>
              <button className="btn btn-outline" disabled={busy} onClick={()=>repay(loan.id, Math.min(250, loan.outstanding_amount))}>Remboursement partiel ({formatHTG(Math.min(250, loan.outstanding_amount))})</button>
              <span className="muted" style={{fontSize:'.8rem'}}>Simulation uniquement — aucun fonds réel.</span>
            </div>}
          {(loan.loan_payments?.length ?? 0) > 0 && <div style={{borderTop:'1px solid var(--border)', paddingTop:'.6rem'}}>
            <strong style={{fontSize:'.9rem'}}>Reçus</strong>
            <ul style={{margin:'.4rem 0 0', paddingLeft:'1.1rem', fontSize:'.85rem'}}>
              {loan.loan_payments?.map(p => <li key={p.reference}>{p.reference} — {formatHTG(p.amount)} ({p.status}) • {p.received_at?.slice(0,10)}</li>)}
            </ul>
          </div>}
        </div></Card>
      ))}
    </div>
  );
}
