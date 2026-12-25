"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/primitives";
import { demoProducts, demoUser } from "@/lib/data/demo";
import { calcFlatFee, formatHTG } from "@/lib/domain/money";
import { evaluateCredit } from "@/lib/domain/scoring";

export default function ApplyPage() {
  const router = useRouter();
  const [productId, setProductId] = useState(demoProducts[0].id);
  const [amount, setAmount] = useState(1500);
  const [termDays, setTermDays] = useState(7);
  const [purpose, setPurpose] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const product = demoProducts.find(p => p.id === productId) ?? demoProducts[0];
  const fee = useMemo(() => calcFlatFee(amount, product.feeType, product.feeValue), [amount, product]);
  const total = amount + fee;

  const eligibility = useMemo(() => evaluateCredit({
    kycVerified: demoUser.kycStatus === "approved",
    accountAgeDays: 120,
    previousLoans: 2,
    repaidLoans: 1,
    latePayments: 0,
    defaults: 0,
    currentOutstanding: 0,
    requestedAmount: amount,
    monthlyIncome: 9000,
    recentApplications30d: 0,
    fraudSignals: 0,
  }), [amount]);

  function submit() {
    setError("");
    if (!accepted) { setError("Vous devez accepter explicitement les conditions."); return; }
    if (amount < product.minAmount || amount > Math.min(product.maxAmount, demoUser.creditLimit)) {
      setError("Montant non éligible selon votre limite."); return;
    }
    // Demo: no real money movement. Persisted to Supabase when configured (see API route).
    sessionStorage.setItem("kredo_demo_application", JSON.stringify({ productId, amount, termDays, fee, total, purpose, createdAt: new Date().toISOString() }));
    router.push("/loans?created=1");
  }

  return (
    <div style={{display:'grid', gap:'1.4rem', maxWidth:920}}>
      <div>
        <h1 style={{margin:0, fontSize:'1.8rem'}}>Demander un microcrédit</h1>
        <p className="muted" style={{margin:'.3rem 0 0'}}>Choisissez un montant et une durée. Toutes les conditions sont affichées avant votre acceptation.</p>
      </div>

      <Card><div style={{padding:'1.25rem', display:'grid', gap:'1rem'}}>
        <div><label className="label" htmlFor="prod">Produit</label>
          <select id="prod" className="input" value={productId} onChange={e=>{const p=demoProducts.find(x=>x.id===e.target.value)!; setProductId(p.id); setTermDays(p.minTermDays); setAmount(p.amountPresets[1] ?? p.minAmount);}}>
            {demoProducts.map(p => <option key={p.id} value={p.id}>{p.name} — min {formatHTG(p.minAmount)}</option>)}
          </select>
          <p className="muted" style={{margin:'.4rem 0 0', fontSize:'.86rem'}}>{product.description}</p>
        </div>

        <div>
          <label className="label">Montant souhaité (HTG)</label>
          <div style={{display:'flex', gap:'.5rem', flexWrap:'wrap'}}>
            {product.amountPresets.map(v => (
              <button type="button" key={v} onClick={()=>setAmount(v)} className={`btn ${amount===v?'btn-primary':'btn-outline'}`} style={{minWidth:96, padding:'.6rem .8rem'}}>{formatHTG(v)}</button>
            ))}
          </div>
        </div>

        <div><label className="label" htmlFor="term">Durée (jours)</label>
          <input id="term" className="input" type="number" value={termDays} min={product.minTermDays} max={product.maxTermDays} onChange={e=>setTermDays(Number(e.target.value))}/>
        </div>

        <div><label className="label" htmlFor="purpose">Motif (facultatif)</label>
          <input id="purpose" className="input" value={purpose} onChange={e=>setPurpose(e.target.value)} placeholder="Transport, dépense imprévue..."/>
        </div>
      </div></Card>

      <Card><div style={{padding:'1.25rem', display:'grid', gap:'.8rem'}}>
        <h2 style={{margin:0, fontSize:'1.2rem'}}>Conditions complètes (exemple configurable)</h2>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Capital</span><strong>{formatHTG(amount)}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Frais du produit</span><strong>{formatHTG(fee)}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between', paddingTop:'.5rem', borderTop:'1px solid var(--border)'}}><span style={{fontWeight:700}}>Total à rembourser</span><strong style={{color:'var(--brand)', fontSize:'1.2rem'}}>{formatHTG(total)}</strong></div>
        <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Échéance</span><strong>{termDays} jours</strong></div>
        <div style={{background:'#f3f8f6', padding:'.85rem', borderRadius:10, fontSize:'.88rem'}}>
          <strong>Évaluation transparente</strong> • Score indicatif: {eligibility.score}/100 • Décision recommandée: {eligibility.recommendedDecision} • Limite: {formatHTG(eligibility.maxAmount)}
          <ul style={{margin:'.5rem 0 0', paddingLeft:'1.1rem', color:'#3c554d'}}>{eligibility.reasons.map(r=><li key={r}>{r}</li>)}</ul>
        </div>
        <label style={{display:'flex', gap:'.6rem', alignItems:'flex-start', fontSize:'.9rem'}}>
          <input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} style={{marginTop:4}}/>
          <span>J&apos;ai lu et j&apos;accepte explicitement le montant total à rembourser, la date d&apos;échéance et les conditions affichées. Je comprends qu&apos;en mode démonstration aucun fonds réel n&apos;est déplacé.</span>
        </label>
        {error && <p className="badge red" style={{margin:0}}>{error}</p>}
        <button className="btn btn-primary" onClick={submit}>Soumettre ma demande</button>
      </div></Card>
    </div>
  );
}
