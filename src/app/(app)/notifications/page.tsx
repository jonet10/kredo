"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession } from "@/lib/client/use-session";
import { createClient } from "@/lib/supabase/client";

interface Notif { id: string; title: string; body: string; channel: string; status: string; created_at: string }

export default function NotificationsPage() {
  const { session, loading } = useSession();
  const [items, setItems] = useState<Notif[]>([]);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const { data } = await createClient().from("notifications").select("*").eq("user_id", session.user.id)
        .order("created_at", { ascending: false }).limit(30);
      setItems((data as Notif[]) ?? []);
    })().catch(() => {});
  }, [session]);

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;

  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:800}}>
      <h1 style={{margin:0, fontSize:'1.8rem'}}>Notifications</h1>
      <Card><div style={{padding:'1.25rem', display:'grid', gap:'.85rem'}}>
        {items.length === 0 ? <p className="muted" style={{margin:0}}>Aucune notification.</p> : items.map(n => (
          <div key={n.id} style={{display:'flex', justifyContent:'space-between', gap:'1rem', borderBottom:'1px solid var(--border)', paddingBottom:'.7rem'}}>
            <div><strong>{n.title}</strong><div className="muted" style={{fontSize:'.86rem'}}>{n.body}</div>
              <div className="muted" style={{fontSize:'.78rem'}}>{n.created_at.slice(0,16).replace('T',' ')} • {n.channel}</div></div>
            <span className="badge">{n.status}</span>
          </div>
        ))}
        <p className="muted" style={{fontSize:'.85rem', margin:'.4rem 0 0'}}>Notifications en-app uniquement. Les canaux non sécurisés ne transmettent jamais de données financières sensibles.</p>
      </div></Card>
    </div>
  );
}
