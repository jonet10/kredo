"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { createClient } from "@/lib/supabase/client";

interface Ticket { id: string; subject: string; message: string; status: string; created_at: string }

export default function SupportPage() {
  const { session, loading } = useSession();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    createClient().from("support_tickets").select("*").eq("user_id", session.user.id)
      .order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => setTickets((data as Ticket[]) ?? []));
  }, [session]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSent(false);
    try {
      await apiFetch("/api/support", "POST", { subject, message });
      setSent(true); setSubject(""); setMessage("");
      const { data } = await createClient().from("support_tickets").select("*").eq("user_id", session?.user.id)
        .order("created_at", { ascending: false }).limit(20);
      setTickets((data as Ticket[]) ?? []);
    } catch (err) { setError(err instanceof Error ? err.message : "Erreur"); }
  }

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;

  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:780}}>
      <h1 style={{margin:0, fontSize:'1.8rem'}}>Assistance</h1>
      <Card><form onSubmit={submit} style={{padding:'1.25rem', display:'grid', gap:'.9rem'}}>
        <p className="muted" style={{margin:0}}>Votre ticket est enregistré dans Supabase et visible par le support. Ne communiquez jamais de mot de passe ou de code secret.</p>
        <div><label className="label" htmlFor="subject">Sujet</label><input id="subject" className="input" value={subject} onChange={e=>setSubject(e.target.value)} required minLength={3} maxLength={200}/></div>
        <div><label className="label" htmlFor="msg">Message</label><textarea id="msg" className="input" rows={4} value={message} onChange={e=>setMessage(e.target.value)} required minLength={5} maxLength={2000}/></div>
        {error && <p className="badge red" style={{margin:0}}>{error}</p>}
        {sent && <span className="badge green">Ticket enregistré.</span>}
        <button className="btn btn-primary" type="submit" disabled={!subject || !message}>Envoyer</button>
      </form></Card>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.1rem'}}>Mes tickets</h2>
        {tickets.length === 0 ? <p className="muted">Aucun ticket.</p> :
          <table className="table"><thead><tr><th>Date</th><th>Sujet</th><th>Statut</th></tr></thead><tbody>
            {tickets.map(t=><tr key={t.id}><td>{t.created_at.slice(0,10)}</td><td>{t.subject}</td><td><span className="badge">{t.status}</span></td></tr>)}
          </tbody></table>}
      </div></Card>
    </div>
  );
}
