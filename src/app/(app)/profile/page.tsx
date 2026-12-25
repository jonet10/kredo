import { Card, StatCard } from "@/components/ui/primitives";
import { demoUser } from "@/lib/data/demo";
import { formatHTG } from "@/lib/domain/money";

export default function ProfilePage() {
  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:900}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Profil & vérification d&apos;identité</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Vos informations personnelles et votre niveau de crédit.</p></div>
      <div className="grid grid-3">
        <StatCard label="Score indicatif" value="72 / 100" hint="Règles transparentes"/>
        <StatCard label="Niveau" value={`Niveau ${demoUser.creditLevel}`} hint="Progression basée sur le risque"/>
        <StatCard label="Limite" value={formatHTG(demoUser.creditLimit)} hint="Configurable par l'administrateur"/>
      </div>
      <Card><div style={{padding:'1.25rem', display:'grid', gap:'.7rem'}}>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Nom complet</span><strong>{demoUser.name}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Email</span><strong>{demoUser.email}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Téléphone</span><strong>{demoUser.phone}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Statut KYC</span><span className="badge green">Approuvé (démo)</span></div>
        <p className="muted" style={{fontSize:'.85rem', margin:'.5rem 0 0'}}>L&apos;upload de pièces d&apos;identité et la revue KYC réelle nécessitent Supabase Storage et une politique de conformité validée.</p>
      </div></Card>
    </div>
  );
}
