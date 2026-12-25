"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [language, setLanguage] = useState("fr");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setMessage(""); setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, phone, language, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur d'inscription");
      if (data.confirmationRequired) {
        setMessage("Compte créé. Confirmez votre adresse email par le lien reçu avant de vous connecter.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur d'inscription");
    } finally { setLoading(false); }
  }

  return (
    <main className="container" style={{padding:'3rem 0', maxWidth:460}}>
      <Link href="/" style={{fontWeight:800, fontSize:'1.2rem', display:'inline-flex', gap:'.5rem', alignItems:'center', marginBottom:'1.5rem'}}>
        <span style={{width:32,height:32,borderRadius:8,background:'var(--brand)',color:'white',display:'inline-flex',alignItems:'center',justifyContent:'center'}}>K</span> KREDO
      </Link>
      <div className="card" style={{padding:'1.75rem'}}>
        <h1 style={{margin:'0 0 .4rem', fontSize:'1.6rem'}}>Créer un compte</h1>
        <p className="muted" style={{margin:'0 0 1.25rem', fontSize:'.92rem'}}>Commencez par votre profil. La vérification d&apos;identité sera demandée avant tout crédit.</p>
        <form onSubmit={onSubmit} style={{display:'grid', gap:'.9rem'}}>
          <div><label className="label" htmlFor="name">Nom complet</label><input id="name" className="input" value={fullName} onChange={e=>setFullName(e.target.value)} required minLength={2}/></div>
          <div><label className="label" htmlFor="email">Adresse email</label><input id="email" className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></div>
          <div><label className="label" htmlFor="phone">Téléphone (+509)</label><input id="phone" className="input" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+509 34 00 0000" required minLength={6}/></div>
          <div><label className="label" htmlFor="lang">Langue</label><select id="lang" className="input" value={language} onChange={e=>setLanguage(e.target.value)}><option value="fr">Français</option><option value="ht">Kreyòl ayisyen</option><option value="en">English</option></select></div>
          <div><label className="label" htmlFor="password">Mot de passe (8 caractères min.)</label><input id="password" className="input" type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} required/></div>
          {error && <p className="badge red" style={{margin:0}}>{error}</p>}
          {message && <p style={{margin:0, padding:'.75rem', background:'#eef7f3', borderRadius:10, fontSize:'.9rem'}}>{message}</p>}
          <button className="btn btn-primary" type="submit" disabled={loading}>{loading ? "Création..." : "Créer mon compte"}</button>
        </form>
        <p className="muted" style={{marginTop:'1.25rem', fontSize:'.9rem'}}>Déjà inscrit ? <Link href="/login" style={{color:'var(--brand)', fontWeight:600}}>Se connecter</Link></p>
      </div>
    </main>
  );
}
