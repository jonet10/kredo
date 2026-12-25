"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Wallet, History, ShieldCheck } from "lucide-react";
import { StatCard, StatusBadge, Card } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { formatHTG } from "@/lib/domain/money";

interface LoanRow {
  id: string; status: string; principal_amount: number; fee_amount: number;
  total_due: number; total_paid: number; outstanding_amount: number; due_date: string | null;
  credit_products?: { name: string } | null;
}

export default function DashboardPage() {
  const { session, loading } = useSession();
  const [loans, setLoans] = useState<LoanRow[]>([]);

  useEffect(() => {
    if (!session) return;
    apiFetch<{ loans: LoanRow[] }>("/api/loans").then(d => setLoans(d.loans ?? [])).catch(() => {});
  }, [session]);

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;

  const active = loans.find(l => ["DISBURSED","ACTIVE","PARTIALLY_REPAID","OVERDUE"].includes(l.status));
  const available = Math.max(0, (session.creditLimit?.available_amount ?? 0) - (active?.outstanding_amount ?? 0));
  const kycLabel = session.kyc?.status ?? "non soumis";

  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:'1rem', flexWrap:'wrap'}}>
        <div>
          <h1 style={{margin:0, fontSize:'1.8rem'}}>Bonjour, {(session.profile?.full_name || session.user.email || "Client").split(' ')[0]}</h1>
          <p className="muted" style={{margin:'.3rem 0 0'}}>Votre situation réelle (mode sandbox, sans fonds réels).</p>
        </div>
        <Link href="/apply" className="btn btn-primary">Demander un crédit <ArrowRight size={17}/></Link>
      </div>

      <div className="grid grid-3">
        <StatCard label="Crédit disponible" value={formatHTG(available)} hint={`Limite: ${formatHTG(session.creditLimit?.max_amount ?? 0)} • Niveau ${session.creditLimit?.level ?? 1}`}/>
        <StatCard label="Montant emprunté" value={formatHTG(active?.total_due ?? 0)} hint={active ? `Capital ${formatHTG(active.principal_amount)} + frais ${formatHTG(active.fee_amount)}` : "Aucun encours"}/>
        <StatCard label="Prochaine échéance" value={active?.due_date ?? "—"} hint={active ? `Reste dû: ${formatHTG(active.outstanding_amount)}` : "Aucune échéance"}/>
      </div>

      <div className="grid grid-2">
        <Card><div style={{padding:'1.25rem'}}>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'.9rem'}}>
            <h2 style={{margin:0, fontSize:'1.15rem'}}>Prêt en cours</h2>
            {active && <StatusBadge status={active.status}/>}
          </div>
          {active ? (
            <div style={{display:'grid', gap:'.75rem'}}>
              <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Produit</span><strong>{active.credit_products?.name ?? "Microcrédit"}</strong></div>
              <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Total à rembourser</span><strong style={{color:'var(--brand)'}}>{formatHTG(active.total_due)}</strong></div>
              <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Déjà remboursé</span><strong>{formatHTG(active.total_paid)}</strong></div>
              <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Reste dû</span><strong>{formatHTG(active.outstanding_amount)}</strong></div>
              <Link href="/loans" className="btn btn-primary" style={{marginTop:'.4rem'}}>Voir l&apos;échéancier & rembourser</Link>
            </div>
          ) : <p className="muted">Aucun prêt actif. Vous pouvez faire une nouvelle demande.</p>}
        </div></Card>

        <div style={{display:'grid', gap:'1rem'}}>
          <Card><div style={{padding:'1.25rem'}}>
            <div style={{display:'flex', gap:'.75rem', alignItems:'center', marginBottom:'.5rem'}}><ShieldCheck color="var(--brand)"/><h2 style={{margin:0,fontSize:'1.1rem'}}>Vérification d&apos;identité</h2></div>
            <p className="muted" style={{margin:'0 0 .8rem', fontSize:'.9rem'}}>Statut KYC: <strong>{kycLabel}</strong> • Niveau {session.creditLimit?.level ?? 1}</p>
            <Link href="/profile" className="btn btn-outline" style={{padding:'.55rem .9rem', fontSize:'.86rem'}}>Gérer mon profil & KYC</Link>
          </div></Card>
          <div className="grid grid-2">
            <Card><Link href="/wallet" style={{padding:'1.1rem', display:'grid', gap:'.5rem'}}><Wallet color="var(--brand)"/><strong>Suivi portefeuille</strong><span className="muted" style={{fontSize:'.85rem'}}>Solde & transactions</span></Link></Card>
            <Card><Link href="/history" style={{padding:'1.1rem', display:'grid', gap:'.5rem'}}><History color="var(--brand)"/><strong>Historique</strong><span className="muted" style={{fontSize:'.85rem'}}>Demandes & reçus</span></Link></Card>
          </div>
        </div>
      </div>
    </div>
  );
}
