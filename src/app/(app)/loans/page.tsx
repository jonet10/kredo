"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Card, StatusBadge } from "@/components/ui/primitives";
import { demoLoans } from "@/lib/data/demo";
import { formatHTG } from "@/lib/domain/money";

interface DemoApplication { amount:number; fee:number; total:number; termDays:number; createdAt:string }

function readStoredApplication(): DemoApplication | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem("kredo_demo_application");
  if (!raw) return null;
  try { return JSON.parse(raw) as DemoApplication; } catch { return null; }
}

function LoansContent() {
  const searchParams = useSearchParams();
  const created = searchParams.get("created") === "1";
  const app = readStoredApplication();
  const [paid, setPaid] = useState<Record<string, number>>({});
  const [receiptCount, setReceiptCount] = useState(0);

  function repay(loanId: string, amount: number) {
    if (!Number.isInteger(amount) || amount <= 0) return;
    setPaid(prev => ({ ...prev, [loanId]: (prev[loanId] ?? 0) + amount }));
    setReceiptCount(c => c + 1);
  }

  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Mes prêts & échéancier</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Suivez vos remboursements et téléchargez vos reçus de démonstration.</p></div>

      {created && app && <Card><div style={{padding:'1.25rem', borderLeft:'4px solid var(--brand)'}}>
        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:'.5rem', flexWrap:'wrap'}}>
          <h2 style={{margin:0, fontSize:'1.15rem'}}>Demande de démonstration enregistrée</h2>
          <span className="badge amber">En examen (sandbox)</span>
        </div>
        <p className="muted" style={{margin:'.5rem 0'}}>Capital {formatHTG(app.amount)} • Frais {formatHTG(app.fee)} • Total {formatHTG(app.total)} • {app.termDays} jours</p>
        <p style={{margin:0, fontSize:'.85rem'}}>Aucune décision financière réelle ni aucun décaissement n&apos;a été exécuté. Une révision humaine est requise avant toute activation.</p>
      </div></Card>}

      {receiptCount > 0 && <div className="card" style={{padding:'1rem', borderLeft:'4px solid var(--brand)'}}>
        <strong>Reçu numérique (sandbox)</strong> — Référence: RECU-SANDBOX-{String(receiptCount).padStart(4,'0')}. Aucun paiement réel confirmé.
      </div>}

      {demoLoans.map(loan => {
        const total = (paid[loan.id] ?? 0);
        const outstanding = Math.max(0, loan.outstanding - total);
        const status = outstanding === 0 ? "REPAID" : loan.status;
        return (
          <Card key={loan.id}><div style={{padding:'1.25rem', display:'grid', gap:'.85rem'}}>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:'.5rem', flexWrap:'wrap'}}>
              <div><strong>{loan.productName}</strong><div className="muted" style={{fontSize:'.84rem'}}>Réf. {loan.id} • Créé le {loan.createdAt}</div></div>
              <StatusBadge status={status}/>
            </div>
            <div className="grid grid-3" style={{gap:'.6rem'}}>
              <div><div className="muted" style={{fontSize:'.8rem'}}>Capital</div><strong>{formatHTG(loan.principal)}</strong></div>
              <div><div className="muted" style={{fontSize:'.8rem'}}>Total dû</div><strong>{formatHTG(loan.totalDue)}</strong></div>
              <div><div className="muted" style={{fontSize:'.8rem'}}>Reste dû</div><strong style={{color:'var(--brand)'}}>{formatHTG(outstanding)}</strong></div>
            </div>
            <div className="muted" style={{fontSize:'.86rem'}}>Échéance: {loan.dueDate} • Montant déjà remboursé: {formatHTG(loan.totalPaid + total)}</div>
            {outstanding > 0 && <div style={{display:'flex', gap:'.6rem', flexWrap:'wrap', alignItems:'center'}}>
              <button className="btn btn-primary" onClick={()=>repay(loan.id, outstanding)}>Rembourser le solde ({formatHTG(outstanding)})</button>
              <button className="btn btn-outline" onClick={()=>repay(loan.id, Math.min(250, outstanding))}>Remboursement partiel (250 HTG)</button>
              <span className="muted" style={{fontSize:'.8rem'}}>Simulation uniquement — aucun fonds réel.</span>
            </div>}
          </div></Card>
        );
      })}
    </div>
  );
}

export default function LoansPage() {
  return <Suspense fallback={<div className="muted">Chargement...</div>}><LoansContent/></Suspense>;
}
