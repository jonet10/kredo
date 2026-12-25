"use client";
import { useState } from "react";
import { Card } from "@/components/ui/primitives";
export default function SupportPage() {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:780}}>
      <h1 style={{margin:0, fontSize:'1.8rem'}}>Assistance</h1>
      <Card><div style={{padding:'1.25rem', display:'grid', gap:'.9rem'}}>
        <p className="muted" style={{margin:0}}>Une question sur votre compte ou une demande ? En mode démonstration, ce formulaire ne crée pas de ticket réel.</p>
        <div><label className="label" htmlFor="subject">Sujet</label><input id="subject" className="input" value={subject} onChange={e=>setSubject(e.target.value)}/></div>
        <div><label className="label" htmlFor="msg">Message</label><textarea id="msg" className="input" rows={4} value={message} onChange={e=>setMessage(e.target.value)}/></div>
        {sent && <span className="badge amber">Simulation uniquement — aucun ticket créé.</span>}
        <button className="btn btn-primary" onClick={()=>setSent(true)} disabled={!subject || !message}>Envoyer (simulation)</button>
      </div></Card>
    </div>
  );
}
