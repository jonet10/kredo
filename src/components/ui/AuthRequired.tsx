import Link from "next/link";
import { Card } from "@/components/ui/primitives";

export function AuthRequired({ title = "Connexion requise" }: { title?: string }) {
  return (
    <Card><div style={{padding:'1.5rem', display:'grid', gap:'.8rem', maxWidth:560}}>
      <h1 style={{margin:0, fontSize:'1.5rem'}}>{title}</h1>
      <p className="muted" style={{margin:0}}>Connectez-vous avec votre compte KREDO pour accéder à vos données réelles enregistrées dans Supabase.</p>
      <div style={{display:'flex', gap:'.7rem', flexWrap:'wrap'}}>
        <Link href="/login" className="btn btn-primary">Se connecter</Link>
        <Link href="/register" className="btn btn-outline">Créer un compte</Link>
      </div>
    </div></Card>
  );
}
