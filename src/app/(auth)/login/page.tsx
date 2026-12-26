"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const me = await fetch("/api/me", { cache: "no-store" });
      if (me.ok) {
        const data = await me.json();
        const roles: string[] = data?.roles ?? [];
        const isStaff = roles.some((r) => ["admin", "credit_agent", "finance_manager"].includes(r));
        router.push(isStaff ? "/admin" : "/dashboard");
        router.refresh();
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur de connexion");
    } finally { setLoading(false); }
  }

  return (
    <main className="container" style={{padding:'3rem 0', maxWidth:460}}>
      <Link href="/" style={{display:'flex', justifyContent:'center', alignItems:'center', marginBottom:'1.5rem'}}>
        <img src="/Logo.png" alt="KREDO — Microcrédit · Confiance · Impact" style={{height:52, width:'auto', display:'block'}} />
      </Link>
      <div className="card" style={{padding:'1.75rem'}}>
        <h1 style={{margin:'0 0 .4rem', fontSize:'1.6rem'}}>Se connecter</h1>
        <p className="muted" style={{margin:'0 0 1.25rem', fontSize:'.92rem'}}>Accédez à votre espace client ou administrateur.</p>
        <div style={{background:'#fff8e6', border:'1px solid #f0dfae', padding:'.75rem', borderRadius:10, fontSize:'.86rem', marginBottom:'1rem'}}>
          <strong>Mode sandbox</strong> : données réelles enregistrées dans Supabase, mais aucun fonds réel déplacé.
        </div>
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
