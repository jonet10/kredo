"use client";
import { useEffect, useState } from "react";
import { Card, StatCard } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { formatHTG } from "@/lib/domain/money";

export default function ProfilePage() {
  const { session, loading, refresh } = useSession();
  const [docType, setDocType] = useState("national_id");
  const [docNumber, setDocNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { void refresh; }, [refresh]);

  async function submitKyc(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true); setError(""); setMessage("");
    try {
      await apiFetch("/api/kyc", "POST", { documentType: docType, documentNumber: docNumber, notes: notes || undefined });
      setMessage("Dossier KYC soumis pour révision humaine. Aucune vérification externe automatique.");
      setDocNumber("");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Erreur"); }
    finally { setSubmitting(false); }
  }

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;
  const p = session.profile;
  const kycStatus = session.kyc?.status ?? "non soumis";

  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:900}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Profil & vérification d&apos;identité</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Vos informations personnelles et votre niveau de crédit.</p></div>
      <div className="grid grid-3">
        <StatCard label="Niveau de crédit" value={`Niveau ${session.creditLimit?.level ?? 1}`} hint="Progression basée sur le risque"/>
        <StatCard label="Limite maximale" value={formatHTG(session.creditLimit?.max_amount ?? 0)} hint="Configurable par l'administrateur"/>
        <StatCard label="Disponible" value={formatHTG(session.creditLimit?.available_amount ?? 0)}/>
      </div>
      <Card><div style={{padding:'1.25rem', display:'grid', gap:'.7rem'}}>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Nom complet</span><strong>{p?.full_name ?? "—"}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Email</span><strong>{p?.email ?? session.user.email}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Téléphone</span><strong>{p?.phone ?? "—"}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Statut du profil</span><strong>{p?.status ?? "—"}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Statut KYC</span><span className={`badge ${kycStatus === "approved" ? "green" : "amber"}`}>{kycStatus}</span></div>
        {session.kyc?.rejection_reason && <p className="muted" style={{fontSize:'.86rem'}}>Motif du refus: {session.kyc.rejection_reason}</p>}
        <p className="muted" style={{fontSize:'.85rem', margin:'.5rem 0 0'}}>L&apos;upload de pièces d&apos;identité et la revue KYC réelle nécessitent Supabase Storage et une politique de conformité validée.</p>
      </div></Card>

      {kycStatus !== "approved" && <Card><form onSubmit={submitKyc} style={{padding:'1.25rem', display:'grid', gap:'.9rem'}}>
        <h2 style={{margin:0, fontSize:'1.15rem'}}>Soumettre un dossier KYC (sandbox)</h2>
        <div><label className="label" htmlFor="doctype">Type de document</label>
          <select id="doctype" className="input" value={docType} onChange={e=>setDocType(e.target.value)}>
            <option value="national_id">Carte d&apos;identité nationale</option>
            <option value="passport">Passeport</option>
            <option value="birth_certificate">Acte de naissance</option>
          </select></div>
        <div><label className="label" htmlFor="docnum">Numéro de document</label><input id="docnum" className="input" value={docNumber} onChange={e=>setDocNumber(e.target.value)} required minLength={4} maxLength={64}/></div>
        <div><label className="label" htmlFor="notes">Notes (facultatif)</label><input id="notes" className="input" value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500}/></div>
        {error && <p className="badge red" style={{margin:0}}>{error}</p>}
        {message && <p style={{margin:0, fontSize:'.9rem', background:'#eef7f3', padding:'.7rem', borderRadius:8}}>{message}</p>}
        <button className="btn btn-primary" type="submit" disabled={submitting}>{submitting ? "Envoi..." : "Soumettre pour révision"}</button>
      </form></Card>}
    </div>
  );
}
