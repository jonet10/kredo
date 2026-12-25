import { Card, StatCard } from "@/components/ui/primitives";
import { demoLedger, demoAdminStats } from "@/lib/data/demo";
import { formatHTG } from "@/lib/domain/money";

export default function AdminFinancePage() {
  const debit = demoLedger.reduce((s,l)=>s+l.debit,0);
  const credit = demoLedger.reduce((s,l)=>s+l.credit,0);
  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:'.6rem'}}>
        <h1 style={{margin:0, fontSize:'1.8rem'}}>Finance & grand livre</h1>
        <a href="/api/reports/export" className="btn btn-outline">Export CSV (démo)</a>
      </div>
      <div className="grid grid-3">
        <StatCard label="Capital décaissé" value={formatHTG(demoAdminStats.totalDisbursed)}/>
        <StatCard label="Capital remboursé" value={formatHTG(demoAdminStats.totalRepaid)}/>
        <StatCard label="Fonds réellement disponibles" value={formatHTG(0)} hint="Aucun fonds réel en mode démo"/>
      </div>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .5rem', fontSize:'1.15rem'}}>Écritures du grand livre</h2>
        <p className="muted" style={{fontSize:'.86rem'}}>Total débit: <strong>{formatHTG(debit)}</strong> • Total crédit: <strong>{formatHTG(credit)}</strong> • {debit===credit ? 'Équilibré' : 'DÉSÉQUILIBRÉ'}</p>
        <table className="table"><thead><tr><th>Journal</th><th>Compte</th><th>Débit</th><th>Crédit</th><th>Memo</th></tr></thead><tbody>
          {demoLedger.map(e=>(<tr key={e.id}><td>{e.journal}</td><td>{e.account}</td><td>{e.debit?formatHTG(e.debit):'—'}</td><td>{e.credit?formatHTG(e.credit):'—'}</td><td className="muted">{e.memo}</td></tr>))}
        </tbody></table>
      </div></Card>
    </div>
  );
}
