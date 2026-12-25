import { Card, StatCard } from "@/components/ui/primitives";
import { formatHTG } from "@/lib/domain/money";
import { demoLoans } from "@/lib/data/demo";

export default function WalletPage() {
  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Portefeuille (suivi comptable)</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Ce portefeuille est un suivi interne, pas un compte de dépôt. Aucune garde de fonds clients sans autorisation.</p></div>
      <div className="grid grid-3">
        <StatCard label="Solde disponible" value={formatHTG(0)} hint="Aucun fonds réellement disponible en mode démo"/>
        <StatCard label="Montant emprunté" value={formatHTG(demoLoans[0].totalDue)} hint="Encours principal + frais"/>
        <StatCard label="Montant remboursé" value={formatHTG(demoLoans[1].totalPaid)} hint="Prêt clôturé (sandbox)"/>
      </div>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Transactions récentes</h2>
        <table className="table"><thead><tr><th>Référence</th><th>Type</th><th>Montant</th><th>Statut</th></tr></thead>
        <tbody>
          <tr><td>TX-DEMO-001</td><td>Décaissement sandbox (prêt)</td><td>{formatHTG(1500)}</td><td><span className="badge amber">Simulé</span></td></tr>
          <tr><td>TX-DEMO-000</td><td>Remboursement sandbox</td><td>{formatHTG(600)}</td><td><span className="badge amber">Simulé</span></td></tr>
        </tbody></table>
      </div></Card>
    </div>
  );
}
