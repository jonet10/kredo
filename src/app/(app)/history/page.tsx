import Link from "next/link";
import { Card, StatusBadge } from "@/components/ui/primitives";
import { demoApplications, demoLoans } from "@/lib/data/demo";
import { formatHTG } from "@/lib/domain/money";

export default function HistoryPage() {
  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Historique financier</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Demandes, prêts et remboursements (données de démonstration).</p></div>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Demandes de crédit</h2>
        <table className="table"><thead><tr><th>Date</th><th>Montant</th><th>Total dû</th><th>Statut</th></tr></thead><tbody>
          {demoApplications.filter(a=>a.userId==='demo-user-1').map(a=>(
            <tr key={a.id}><td>{a.createdAt}</td><td>{formatHTG(a.amount)}</td><td>{formatHTG(a.totalRepayable)}</td><td><StatusBadge status={a.status}/></td></tr>
          ))}
        </tbody></table>
      </div></Card>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Prêts</h2>
        <table className="table"><thead><tr><th>Référence</th><th>Produit</th><th>Total dû</th><th>Remboursé</th><th>Statut</th></tr></thead><tbody>
          {demoLoans.map(l=>(<tr key={l.id}><td>{l.id}</td><td>{l.productName}</td><td>{formatHTG(l.totalDue)}</td><td>{formatHTG(l.totalPaid)}</td><td><StatusBadge status={l.status}/></td></tr>))}
        </tbody></table>
        <Link href="/apply" className="btn btn-primary" style={{marginTop:'1rem'}}>Nouvelle demande</Link>
      </div></Card>
    </div>
  );
}
