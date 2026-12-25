"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isDemoMode } from "@/lib/env";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const demo = isDemoMode();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      if (demo) {
        router.push("/dashboard");
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.push("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur de connexion");
    } finally { setLoading(false); }
  }

  return (
    <main className="container" style={{padding:'3rem 0', maxWidth:460}}>
      <Link href="/" style={{fontWeight:800, fontSize:'1.2rem', display:'inline-flex', gap:'.5rem', alignItems:'center', marginBottom:'1.5rem'}}>
        <span style={{width:32,height:32,borderRadius:8,background:'var(--brand)',color:'white',display:'inline-flex',alignItems:'center',justifyContent:'center'}}>K</span> KREDO
      </Link>
      <div className="card" style={{padding:'1.75rem'}}>
        <h1 style={{margin:'0 0 .4rem', fontSize:'1.6rem'}}>Se connecter</h1>
        <p className="muted" style={{margin:'0 0 1.25rem', fontSize:'.92rem'}}>Accédez à votre espace client ou administrateur.</p>
        {demo && <div style={{background:'#eef7f3', border:'1px solid #cfe8dd', padding:'.75rem', borderRadius:10, fontSize:'.86rem', marginBottom:'1rem'}}>
          <strong>Mode démonstration</strong> : connexion simulée, aucune donnée réelle. Configurez Supabase pour activer l&apos;authentification réelle.
        </div>}
        <form onSubmit={onSubmit} style={{display:'grid', gap:'1rem'}}>
          <div><label className="label" htmlFor="email">Adresse email</label><input id="email" className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@exemple.ht" required/></div>
          <div><label className="label" htmlFor="password">Mot de passe</label><input id="password" className="input" type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={6}/></div>
          {error && <p className="badge red" style={{margin:0}}>{error}</p>}
          <button className="btn btn-primary" type="submit" disabled={loading}>{loading ? "Connexion..." : "Se connecter"}</button>
        </form>
        <p className="muted" style={{marginTop:'1.25rem', fontSize:'.9rem'}}>Pas encore de compte ? <Link href="/register" style={{color:'var(--brand)', fontWeight:600}}>Créer un compte</Link></p>
      </div>
    </main>
  );
}
