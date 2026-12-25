"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isDemoMode } from "@/lib/env";

const nav = [
  { href:"/dashboard", label:"Accueil" },
  { href:"/apply", label:"Demander un crédit" },
  { href:"/loans", label:"Mes prêts" },
  { href:"/wallet", label:"Portefeuille" },
  { href:"/telecom", label:"Téléphone" },
  { href:"/history", label:"Historique" },
  { href:"/notifications", label:"Notifications" },
  { href:"/profile", label:"Profil" },
  { href:"/support", label:"Assistance" },
  { href:"/admin", label:"Back-office" },
  { href:"/admin/users", label:"Utilisateurs" },
  { href:"/admin/finance", label:"Finance" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const demo = isDemoMode();

  async function logout() {
    if (!demo) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push("/login");
  }

  return (
    <div style={{minHeight:'100vh'}}>
      <header style={{background:'white', borderBottom:'1px solid var(--border)'}}>
        <div className="container" style={{display:'flex', alignItems:'center', justifyContent:'space-between', padding:'.85rem 0', gap:'1rem', flexWrap:'wrap'}}>
          <Link href="/" style={{display:'flex', alignItems:'center', gap:'.55rem', fontWeight:800, fontSize:'1.15rem'}}>
            <span style={{width:32,height:32,borderRadius:8,background:'var(--brand)',color:'white',display:'inline-flex',alignItems:'center',justifyContent:'center'}}>K</span> KREDO
          </Link>
          <nav style={{display:'flex', gap:'.3rem', flexWrap:'wrap'}}>
            {nav.map(item => (
              <Link key={item.href} href={item.href} style={{
                padding:'.5rem .75rem', borderRadius:8, fontSize:'.88rem', fontWeight:600,
                background: pathname === item.href ? 'var(--brand-soft)' : 'transparent',
                color: pathname === item.href ? 'var(--brand)' : '#385048',
              }}>{item.label}</Link>
            ))}
          </nav>
          <button className="btn btn-outline" style={{padding:'.45rem .8rem', fontSize:'.85rem'}} onClick={logout}>Déconnexion</button>
        </div>
      </header>
      {demo && <div style={{background:'#fff8e6', borderBottom:'1px solid #f0dfae', color:'#6d4d00', fontSize:'.82rem', padding:'.45rem 0'}}>
        <div className="container"><strong>MODE DÉMONSTRATION / SANDBOX</strong> — Données de démonstration, aucun fonds réel déplacé. Aucune intégration opérateur réelle active.</div>
      </div>}
      <main className="container" style={{padding:'1.75rem 0 3rem'}}>{children}</main>
    </div>
  );
}
