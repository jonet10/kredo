import { StatCard, Card, StatusBadge } from "@/components/ui/primitives";
import { demoAdminStats, demoApplications, demoLedger } from "@/lib/data/demo";
import { formatHTG } from "@/lib/domain/money";

export default function AdminPage() {
  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:'.6rem'}}>
        <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Back-office</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Administration, analyse de crédit et grand livre (données de démonstration).</p></div>
        <span className="badge amber">Accès démo • RBAC à connecter à Supabase</span>
      </div>

      <div className="grid grid-3">
        <StatCard label="Clients" value={String(demoAdminStats.totalClients)} hint={`${demoAdminStats.verifiedClients} vérifiés`}/>
        <StatCard label="Demandes en attente" value={String(demoAdminStats.pendingApplications)} />
        <StatCard label="Prêts actifs" value={String(demoAdminStats.activeLoans)} />
        <StatCard label="Capital décaissé" value={formatHTG(demoAdminStats.totalDisbursed)} />
        <StatCard label="Capital remboursé" value={formatHTG(demoAdminStats.totalRepaid)} />
        <StatCard label="Créances en retard" value={formatHTG(demoAdminStats.overdueAmount)} />
        <StatCard label="Taux de remboursement" value={`${demoAdminStats.repaymentRate}%`} />
        <StatCard label="Encours total" value={formatHTG(demoAdminStats.outstandingPortfolio)} />
        <StatCard label="Fonds réellement disponibles" value={formatHTG(demoAdminStats.availableFunds)} hint="Aucun fonds réel en mode démo"/>
      </div>

      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Demandes à examiner</h2>
        <table className="table"><thead><tr><th>ID</th><th>Montant</th><th>Total dû</th><th>Statut</th><th>Date</th></tr></thead><tbody>
          {demoApplications.map(a=>(
            <tr key={a.id}><td>{a.id}</td><td>{formatHTG(a.amount)}</td><td>{formatHTG(a.totalRepayable)}</td><td><StatusBadge status={a.status}/></td><td>{a.createdAt}</td></tr>
          ))}
        </tbody></table>
      </div></Card>

      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.15rem'}}>Grand livre (partie double)</h2>
        <p className="muted" style={{fontSize:'.86rem', margin:'0 0 .8rem'}}>Chaque journal est équilibré : total débit = total crédit. Écritures validées immuables.</p>
        <table className="table"><thead><tr><th>Journal</th><th>Date</th><th>Compte</th><th>Débit</th><th>Crédit</th><th>Memo</th></tr></thead><tbody>
          {demoLedger.map(e=>(
            <tr key={e.id}><td>{e.journal}</td><td>{e.date}</td><td>{e.account}</td><td>{e.debit ? formatHTG(e.debit) : '—'}</td><td>{e.credit ? formatHTG(e.credit) : '—'}</td><td className="muted">{e.memo}</td></tr>
          ))}
        </tbody></table>
      </div></Card>
    </div>
  );
}
