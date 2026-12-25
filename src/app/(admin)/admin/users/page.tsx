import { Card } from "@/components/ui/primitives";
import { demoUser } from "@/lib/data/demo";
import { formatHTG } from "@/lib/domain/money";

export default function AdminUsersPage() {
  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <h1 style={{margin:0, fontSize:'1.8rem'}}>Gestion des utilisateurs & KYC</h1>
      <div className="grid grid-3">
        <Card><div style={{padding:'1.1rem'}}><div className="muted">Clients (démo)</div><strong style={{fontSize:'1.5rem'}}>128</strong></div></Card>
        <Card><div style={{padding:'1.1rem'}}><div className="muted">KYC approuvé</div><strong style={{fontSize:'1.5rem'}}>84</strong></div></Card>
        <Card><div style={{padding:'1.1rem'}}><div className="muted">Suspendus</div><strong style={{fontSize:'1.5rem'}}>0</strong></div></Card>
      </div>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.1rem'}}>Dossiers clients (démo)</h2>
        <table className="table"><thead><tr><th>Utilisateur</th><th>KYC</th><th>Limite</th><th>Score</th><th>Action</th></tr></thead><tbody>
          <tr><td>{demoUser.name}<div className="muted" style={{fontSize:'.82rem'}}>{demoUser.email}</div></td><td><span className="badge green">Approuvé</span></td><td>{formatHTG(demoUser.creditLimit)}</td><td>72</td><td><span className="muted">Voir</span></td></tr>
        </tbody></table>
        <p className="muted" style={{fontSize:'.85rem', marginTop:'.8rem'}}>Les actions de suspension, KYC et changement de limite nécessitent RBAC réel + journal d&apos;audit Supabase.</p>
      </div></Card>
    </div>
  );
}

