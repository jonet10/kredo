"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { createClient } from "@/lib/supabase/client";
import { formatHTG } from "@/lib/domain/money";

function makeApplicationKey(): string {
  return `app-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface Product {
  id: string; code: string; name: string; description: string;
  min_amount: number; max_amount: number; min_term_days: number; max_term_days: number;
  fee_type: "flat" | "percent"; fee_value: number; config: { amount_presets?: number[] };
}

interface SubmitResult {
  application_id: string; status: string; fee_amount: number; total_repayable: number;
  idempotent: boolean; score?: { score: number; recommended_decision: string; reasons: string[] };
}

export default function ApplyPage() {
  const { session, loading } = useSession();
  const [products, setProducts] = useState<Product[]>([]);
  const [code, setCode] = useState("EMERGENCY_7D");
  const [amount, setAmount] = useState(1500);
  const [purpose, setPurpose] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [key, setKey] = useState("");
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.from("credit_products").select("*").eq("is_active", true).order("min_term_days").then(({ data }) => {
      if (data && data.length > 0) {
        setProducts(data as Product[]);
        setCode((data[0] as Product).code);
        setAmount((data[0] as Product).config?.amount_presets?.at(-1) ?? (data[0] as Product).max_amount);
      }
    });
  }, []);

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;

  const product = products.find(p => p.code === code);
  const fee = product ? (product.fee_type === "percent" ? Math.round(amount * product.fee_value / 100) : product.fee_value) : 0;
  const total = amount + fee;
  const presets = product?.config?.amount_presets ?? [250, 500, 1000, 1500];

  async function submit() {
    if (!accepted || !product) return;
    setSubmitting(true); setError("");
    const currentKey = key || makeApplicationKey();
    if (!key) setKey(currentKey);
    try {
      const data = await apiFetch<SubmitResult>("/api/loans/applications", "POST", {
        productCode: product.code, amount, termDays: product.min_term_days,
        purpose: purpose || undefined, idempotencyKey: currentKey, acceptedTerms: true,
      });
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally { setSubmitting(false); }
  }

  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:860}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Demander un microcrédit d&apos;urgence</h1>
        <p className="muted" style={{margin:'.3rem 0 0'}}>Tarifs configurables, analyse explicable et révision humaine obligatoire. Aucun fonds réel en mode sandbox.</p></div>

      {session.kyc?.status !== "approved" && <div className="card" style={{padding:'1rem', borderLeft:'4px solid #d97706'}}>
        <strong>Vérification d&apos;identité requise</strong> — Votre dossier KYC est actuellement « {session.kyc?.status ?? "non soumis"} ».
        Une demande sans KYC approuvé sera refusée par les règles de risque. <Link href="/profile">Soumettre mon KYC</Link>
      </div>}

      {result ? <Card><div style={{padding:'1.4rem', display:'grid', gap:'.8rem'}}>
        <div style={{display:'flex', justifyContent:'space-between', gap:'.5rem', flexWrap:'wrap'}}>
          <h2 style={{margin:0, fontSize:'1.25rem'}}>Demande enregistrée</h2>
          <span className="badge amber">{result.status === "rejected" ? "Refusée (règles de risque)" : "En attente d'analyse humaine"}</span>
        </div>
        <p className="muted" style={{margin:0}}>Référence: {result.application_id} • Capital {formatHTG(amount)} • Frais {formatHTG(result.fee_amount)} • Total {formatHTG(result.total_repayable)} • {product?.min_term_days ?? 7} jours</p>
        {result.score && <div style={{background:'#f6f8f7', padding:'.9rem', borderRadius:10}}>
          <strong>Explication du score ({result.score.score}/100, {result.score.recommended_decision})</strong>
          <ul style={{margin:'.5rem 0 0', paddingLeft:'1.2rem', fontSize:'.9rem'}}>{result.score.reasons.map((r,i)=><li key={i}>{r}</li>)}</ul>
        </div>}
        <p style={{margin:0, fontSize:'.88rem'}}>Aucune décision automatique définitive ni aucun décaissement : un agent de crédit doit examiner le dossier.</p>
        <div style={{display:'flex', gap:'.7rem'}}><Link href="/loans" className="btn btn-primary">Voir mes prêts</Link><Link href="/history" className="btn btn-outline">Historique</Link></div>
      </div></Card> : (
        <Card><div style={{padding:'1.4rem', display:'grid', gap:'1.1rem'}}>
          <div><label className="label" htmlFor="product">Produit</label>
            <select id="product" className="input" value={code} onChange={e=>{ setCode(e.target.value); const p=products.find(x=>x.code===e.target.value); if(p) setAmount(p.config?.amount_presets?.at(-1) ?? p.max_amount); }}>
              {products.map(p=><option key={p.code} value={p.code}>{p.name} ({p.min_term_days} jours)</option>)}
            </select>
            {product && <p className="muted" style={{margin:'.4rem 0 0', fontSize:'.86rem'}}>{product.description}</p>}
          </div>
          {product && <div><label className="label" htmlFor="amount">Montant souhaité (HTG) — {formatHTG(product.min_amount)} à {formatHTG(product.max_amount)}</label>
            <div style={{display:'flex', gap:'.5rem', flexWrap:'wrap'}}>
              {presets.filter(v=>v>=product.min_amount && v<=product.max_amount).map(v=>
                <button key={v} type="button" className={`btn ${amount===v?'btn-primary':'btn-outline'}`} onClick={()=>setAmount(v)}>{formatHTG(v)}</button>)}
            </div></div>}
          <div><label className="label" htmlFor="purpose">Motif (facultatif)</label><input id="purpose" className="input" value={purpose} onChange={e=>setPurpose(e.target.value)} maxLength={300} placeholder="Ex. transport, médicaments, réparation"/></div>
          <div className="card" style={{padding:'1rem', background:'var(--brand-soft)'}}>
            <div style={{display:'flex', justifyContent:'space-between'}}><span>Capital</span><strong>{formatHTG(amount)}</strong></div>
            <div style={{display:'flex', justifyContent:'space-between'}}><span>Frais ({product?.fee_type === "percent" ? `${product.fee_value}%` : "forfait"})</span><strong>{formatHTG(fee)}</strong></div>
            <div style={{display:'flex', justifyContent:'space-between', borderTop:'1px solid var(--border)', paddingTop:'.5rem', marginTop:'.5rem'}}><strong>Total à rembourser</strong><strong style={{color:'var(--brand)', fontSize:'1.1rem'}}>{formatHTG(total)}</strong></div>
            <p className="muted" style={{margin:'.5rem 0 0', fontSize:'.82rem'}}>Montants indicatifs configurables, non définitifs. Aucun fonds réel déplacé.</p>
          </div>
          <label style={{display:'flex', gap:'.6rem', alignItems:'flex-start', fontSize:'.9rem'}}>
            <input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} style={{marginTop:'.25rem'}}/>
            <span>J&apos;ai lu et j&apos;accepte explicitement les conditions affichées ({formatHTG(total)} à rembourser sous {product?.min_term_days ?? 7} jours). Je comprends qu&apos;une révision humaine est requise et qu&apos;aucun fonds réel n&apos;est déplacé en sandbox.</span>
          </label>
          {error && <p className="badge red" style={{margin:0}}>{error}</p>}
          <button className="btn btn-primary" disabled={!accepted || !product || submitting} onClick={submit}>{submitting ? "Envoi..." : "Soumettre ma demande"}</button>
        </div></Card>
      )}
    </div>
  );
}
