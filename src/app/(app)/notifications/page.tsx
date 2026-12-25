import { Card } from "@/components/ui/primitives";
export default function NotificationsPage() {
  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:780}}>
      <h1 style={{margin:0, fontSize:'1.8rem'}}>Notifications</h1>
      <Card><div style={{padding:'1.25rem', display:'grid', gap:'.85rem'}}>
        <div style={{display:'flex', justifyContent:'space-between'}}><div><strong>Demande reçue</strong><div className="muted" style={{fontSize:'.86rem'}}>Votre demande de démonstration a été enregistrée.</div></div><span className="badge amber">Démo</span></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><div><strong>Échéance proche</strong><div className="muted" style={{fontSize:'.86rem'}}>Un rappel sécurisé sera envoyé avant la date dûe (in-app/email).</div></div><span className="badge">Planifié</span></div>
        <p className="muted" style={{fontSize:'.85rem', margin:'.4rem 0 0'}}>Les notifications non sécurisées (SMS/WhatsApp) ne contiendront jamais de données financières sensibles.</p>
      </div></Card>
    </div>
  );
}
