import Link from "next/link";
import { ArrowRight, Wallet, History, ShieldCheck } from "lucide-react";
import { StatCard, StatusBadge, Card } from "@/components/ui/primitives";
import { demoUser, demoLoans } from "@/lib/data/demo";
import { formatHTG } from "@/lib/domain/money";

export default function DashboardPage() {
  const active = demoLoans.find(l => l.status !== "REPAID");
  const available = Math.max(0, demoUser.availableCredit - (active?.outstanding ?? 0));
  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:'1rem', flexWrap:'wrap'}}>
        <div>
          <h1 style={{margin:0, fontSize:'1.8rem'}}>Bonjour, {demoUser.name.split(' ')[0]}</h1>
          <p className="muted" style={{margin:'.3rem 0 0'}}>Voici votre situation financière en un coup d&apos;œil.</p>
        </div>
        <Link href="/apply" className="btn btn-primary">Demander un crédit <ArrowRight size={17}/></Link>
      </div>

      <div className="grid grid-3">
        <StatCard label="Crédit disponible" value={formatHTG(available)} hint={`Limite du profil: ${formatHTG(demoUser.creditLimit)} • Niveau ${demoUser.creditLevel}`}/>
        <StatCard label="Montant emprunté" value={formatHTG(active?.totalDue ?? 0)} hint={active ? `Capital ${formatHTG(active.principal)} + frais ${formatHTG(active.fee)}` : "Aucun encours"}/>
        <StatCard label="Prochaine échéance" value={active?.dueDate ?? "—"} hint={active ? `Montant dû: ${formatHTG(active.nextDueAmount)}` : "Aucune échéance"}/>
      </div>

      <div className="grid grid-2">
        <Card>
          <div style={{padding:'1.25rem'}}>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'.9rem'}}>
              <h2 style={{margin:0, fontSize:'1.15rem'}}>Prêt en cours</h2>
              <StatusBadge status={active?.status ?? "REPAID"}/>
            </div>
            {active ? (
              <div style={{display:'grid', gap:'.75rem'}}>
                <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Produit</span><strong>{active.productName}</strong></div>
                <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Total à rembourser</span><strong style={{color:'var(--brand)'}}>{formatHTG(active.totalDue)}</strong></div>
                <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Déjà remboursé</span><strong>{formatHTG(active.totalPaid)}</strong></div>
                <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Reste dû</span><strong>{formatHTG(active.outstanding)}</strong></div>
                <div style={{display:'flex', gap:'.6rem', marginTop:'.5rem'}}>
                  <Link href={`/loans?loan=${active.id}`} className="btn btn-primary" style={{flex:1}}>Voir l&apos;échéancier & rembourser</Link>
                </div>
              </div>
            ) : <p className="muted">Aucun prêt actif. Vous pouvez faire une nouvelle demande.</p>}
          </div>
        </Card>

        <div style={{display:'grid', gap:'1rem'}}>
          <Card><div style={{padding:'1.25rem'}}>
            <div style={{display:'flex', gap:'.75rem', alignItems:'center', marginBottom:'.5rem'}}><ShieldCheck color="var(--brand)"/><h2 style={{margin:0,fontSize:'1.1rem'}}>Vérification d&apos;identité</h2></div>
            <p className="muted" style={{margin:'0 0 .8rem', fontSize:'.9rem'}}>Statut KYC: <strong>Approuvé</strong> (démo). Niveau de crédit {demoUser.creditLevel}.</p>
            <Link href="/profile" className="btn btn-outline" style={{padding:'.55rem .9rem', fontSize:'.86rem'}}>Gérer mon profil</Link>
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

