"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { createClient } from "@/lib/supabase/client";
import { formatHTG } from "@/lib/domain/money";

interface TelTx { id: string; reference: string; amount: number; status: string; operator: string; phone_number: string; created_at: string }

export default function TelecomPage() {
  const { session, loading } = useSession();
  const [phone, setPhone] = useState("+509 34000000");
  const [operator, setOperator] = useState<"digicel" | "natcom">("digicel");
  const [amount, setAmount] = useState(200);
  const [items, setItems] = useState<TelTx[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session) return;
    createClient().from("telecom_transactions").select("*").eq("user_id", session.user.id)
      .order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => setItems((data as TelTx[]) ?? []));
  }, [session]);

  async function submit() {
    setBusy(true); setError(""); setMessage("");
    try {
      const r = await apiFetch<{ reference: string; notice: string }>("/api/telecom/sandbox", "POST", {
        phone: phone.replace(/\s+/g, "").replace(/(\+509)([0-9]{8})/, "$1 $2"),
        operator, amount,
        idempotencyKey: `tel-${Date.now()}-${Math.random().toString(36).slice(2,10)}`,
      });
      setMessage(`${r.notice} (Réf. ${r.reference})`);
      const { data } = await createClient().from("telecom_transactions").select("*").eq("user_id", session?.user.id)
        .order("created_at", { ascending: false }).limit(20);
      setItems((data as TelTx[]) ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    finally { setBusy(false); }
  }

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;

  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:780}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Crédit téléphone & forfait Internet</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Module indépendant — intégrations Digicel/Natcom en attente de contrats et API officielles.</p></div>
      <div className="badge amber" style={{width:'fit-content'}}>Sandbox uniquement : aucune recharge réelle effectuée</div>
      <Card><div style={{padding:'1.25rem', display:'grid', gap:'1rem'}}>
        <div><label className="label" htmlFor="phone">Numéro de téléphone (+509)</label><input id="phone" className="input" value={phone} onChange={e=>setPhone(e.target.value)}/></div>
        <div><label className="label" htmlFor="operator">Opérateur</label>
          <select id="operator" className="input" value={operator} onChange={e=>setOperator(e.target.value as "digicel" | "natcom")}>
            <option value="digicel">Digicel (simulation)</option><option value="natcom">Natcom (simulation)</option>
          </select></div>
        <div><label className="label" htmlFor="amount">Montant (HTG)</label><select id="amount" className="input" value={amount} onChange={e=>setAmount(Number(e.target.value))}>{[100,200,500,1000].map(v=><option key={v} value={v}>{formatHTG(v)}</option>)}</select></div>
        {error && <p className="badge red" style={{margin:0}}>{error}</p>}
        {message && <div style={{background:'#fff8e6', border:'1px solid #f0dfae', padding:'.8rem', borderRadius:10, fontSize:'.9rem'}}>{message}</div>}
        <button className="btn btn-primary" disabled={busy} onClick={submit}>{busy ? "Enregistrement..." : "Simuler une avance (sandbox)"}</button>
      </div></Card>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.1rem'}}>Simulations enregistrées</h2>
        {items.length === 0 ? <p className="muted">Aucune simulation.</p> :
          <table className="table"><thead><tr><th>Date</th><th>Opérateur</th><th>Numéro</th><th>Montant</th><th>Référence</th></tr></thead><tbody>
            {items.map(t=><tr key={t.id}><td>{t.created_at.slice(0,10)}</td><td>{t.operator}</td><td>{t.phone_number}</td><td>{formatHTG(t.amount)}</td><td className="muted">{t.reference.slice(0,26)}</td></tr>)}
          </tbody></table>}
      </div></Card>
    </div>
  );
}
