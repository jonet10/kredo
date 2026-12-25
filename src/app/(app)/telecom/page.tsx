"use client";
import { useState } from "react";
import { Card } from "@/components/ui/primitives";
import { SandboxTelecomProvider } from "@/lib/domain/telecom";
import { formatHTG } from "@/lib/domain/money";

const provider = new SandboxTelecomProvider();

export default function TelecomPage() {
  const [phone, setPhone] = useState("+509 34 00 0000");
  const [amount, setAmount] = useState(200);
  const [message, setMessage] = useState("");
  const operator = provider.detectOperator(phone);

  async function submit() {
    const r = await provider.requestTopUp({ phone, amount, idempotencyKey: `tel-${Date.now()}` });
    setMessage(`${r.message} (Réf. ${r.reference})`);
  }

  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:780}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Crédit téléphone & forfait Internet</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Module indépendant — intégrations Digicel/Natcom en attente de contrats et API officielles.</p></div>
      <div className="badge amber" style={{width:'fit-content'}}>Sandbox uniquement : aucune recharge réelle effectuée</div>
      <Card><div style={{padding:'1.25rem', display:'grid', gap:'1rem'}}>
        <div><label className="label" htmlFor="phone">Numéro de téléphone</label><input id="phone" className="input" value={phone} onChange={e=>setPhone(e.target.value)}/></div>
        <div className="muted" style={{fontSize:'.88rem'}}>Opérateur détecté: <strong>{operator === 'unknown' ? 'Non détecté (sélection manuelle requise en production)' : operator.toUpperCase()}</strong></div>
        <div><label className="label" htmlFor="amount">Montant (HTG)</label><select id="amount" className="input" value={amount} onChange={e=>setAmount(Number(e.target.value))}>{[100,200,500,1000].map(v=><option key={v} value={v}>{formatHTG(v)}</option>)}</select></div>
        {message && <div style={{background:'#fff8e6', border:'1px solid #f0dfae', padding:'.8rem', borderRadius:10, fontSize:'.9rem'}}>{message}</div>}
        <button className="btn btn-primary" onClick={submit}>Simuler une avance (sandbox)</button>
      </div></Card>
    </div>
  );
}
