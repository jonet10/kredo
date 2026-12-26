import Link from "next/link";
import { ArrowRight, Shield, Clock3, Smartphone, BadgeCheck, Wallet, BarChart3 } from "lucide-react";

export default function Home() {
  return (
    <div style={{minHeight:'100vh', background:'url(/Fond.png) center/cover no-repeat fixed', position:'relative', color:'#0f1f1a'}}>
      <div style={{position:'fixed', inset:0, background:'linear-gradient(180deg, rgba(246,248,247,.82), rgba(246,248,247,.92))', pointerEvents:'none', zIndex:0}} />
      <div style={{position:'relative', zIndex:1}}>
      <header style={{borderBottom:'1px solid var(--border)', background:'rgba(246,248,247,.88)', position:'sticky', top:0, backdropFilter:'blur(8px)'}}>
        <div className="container" style={{display:'flex', alignItems:'center', justifyContent:'space-between', padding:'1rem 0', gap:'1rem'}}>
          <Link href="/" style={{display:'flex', alignItems:'center', gap:'.6rem'}}>
            <img src="/Logo.png" alt="KREDO — Microcrédit · Confiance · Impact" style={{height:38, width:'auto', display:'block'}} />
          </Link>
          <nav style={{display:'flex', gap:'1rem', alignItems:'center', flexWrap:'wrap'}}>
            <Link href="#comment" className="muted">Comment ça marche</Link>
            <Link href="#produits" className="muted">Produits</Link>
            <Link href="/login" className="btn btn-outline" style={{padding:'.6rem 1rem'}}>Se connecter</Link>
            <Link href="/register" className="btn btn-primary" style={{padding:'.6rem 1rem'}}>Créer un compte</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="container" style={{padding:'4.5rem 0 2.5rem', display:'grid', gap:'2rem', gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))', alignItems:'center'}}>
          <div>
            <span className="badge green">Conçu pour Haïti • HTG • FR / Kreyòl / EN</span>
            <h1 style={{fontSize:'clamp(2rem,5vw,3.4rem)', lineHeight:1.08, margin:'1rem 0', letterSpacing:'-.02em'}}>
              Le microcrédit d&apos;urgence, <span style={{color:'var(--brand)'}}>simple et transparent.</span>
            </h1>
            <p className="muted" style={{fontSize:'1.1rem', lineHeight:1.7, maxWidth:640}}>
              KREDO aide les particuliers et petits commerçants à accéder rapidement à un petit crédit quand l&apos;imprévu arrive. 
              Demande en ligne, conditions claires, suivi des remboursements et historique en un seul endroit.
            </p>
            <div style={{display:'flex', gap:'.8rem', marginTop:'1.5rem', flexWrap:'wrap'}}>
              <Link href="/register" className="btn btn-primary">Demander un crédit <ArrowRight size={18} /></Link>
              <Link href="/login" className="btn btn-outline">Accéder à mon espace</Link>
            </div>
            <p className="muted" style={{fontSize:'.85rem', marginTop:'1rem'}}>
              Mode démo/sandbox: aucune transaction réelle n&apos;est effectuée sans configuration et autorisations réglementaires.
            </p>
          </div>
          <div className="card" style={{padding:'1.25rem', background:'linear-gradient(180deg,#ffffff,#f3faf7)'}}>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1rem'}}>
              <div>
                <p className="muted" style={{margin:0,fontSize:'.85rem'}}>Crédit disponible</p>
                <p style={{margin:'.2rem 0 0', fontSize:'2rem', fontWeight:800}}>1 500 HTG</p>
              </div>
              <span className="badge green">Profil vérifié</span>
            </div>
            <div className="card" style={{padding:'1rem', marginBottom:'1rem', borderColor:'#d7ece3'}}>
              <div style={{display:'flex', justifyContent:'space-between', marginBottom:'.5rem'}}><span className="muted">Montant demandé</span><strong>1 500 HTG</strong></div>
              <div style={{display:'flex', justifyContent:'space-between', marginBottom:'.5rem'}}><span className="muted">Frais (exemple)</span><strong>250 HTG</strong></div>
              <div style={{display:'flex', justifyContent:'space-between', marginBottom:'.5rem'}}><span className="muted">Total à rembourser</span><strong style={{color:'var(--brand)'}}>1 750 HTG</strong></div>
              <div style={{display:'flex', justifyContent:'space-between'}}><span className="muted">Échéance</span><strong>7 jours</strong></div>
            </div>
            <div style={{display:'grid', gap:'.6rem'}}>
              {['Conditions affichées avant acceptation','Historique et reçus numériques','Décision explicable et traçable'].map(t => (
                <div key={t} style={{display:'flex', gap:'.6rem', alignItems:'flex-start', fontSize:'.92rem'}}>
                  <BadgeCheck size={18} color="var(--brand)" style={{marginTop:2}}/> <span>{t}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="produits" className="container" style={{padding:'1.5rem 0 2rem'}}>
          <h2 style={{fontSize:'1.8rem', marginBottom:'.4rem'}}>Des services financiers utiles, étape par étape</h2>
          <p className="muted" style={{marginBottom:'1.2rem'}}>Le MVP démarre avec le microcrédit d&apos;urgence. Les autres modules s&apos;activent selon les autorisations et partenariats.</p>
          <div className="grid grid-3">
            {[
              {icon:Clock3, title:'Microcrédit d\'urgence', desc:'250 à 5 000 HTG selon éligibilité. Décision rapide, conditions claires.', badge:'MVP'},
              {icon:Smartphone, title:'Crédit téléphone & data', desc:'Avances Digicel/Natcom via adaptateurs officiels (sandbox pour l\'instant).', badge:'Bientôt'},
              {icon:Wallet, title:'Portefeuille & remboursements', desc:'Suivi du solde, échéances, reçus et historique des transactions.', badge:'MVP'},
            ].map((c) => (
              <div key={c.title} className="card" style={{padding:'1.25rem'}}>
                <div style={{display:'flex', justifyContent:'space-between', alignItems:'flex-start'}}>
                  <div style={{width:42,height:42,borderRadius:10,background:'var(--brand-soft)', color:'var(--brand)', display:'flex', alignItems:'center', justifyContent:'center'}}><c.icon size={22}/></div>
                  <span className={`badge ${c.badge==='MVP' ? 'green':''}`}>{c.badge}</span>
                </div>
                <h3 style={{margin:'1rem 0 .4rem', fontSize:'1.1rem'}}>{c.title}</h3>
                <p className="muted" style={{margin:0, lineHeight:1.7}}>{c.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="comment" style={{background:'white', borderTop:'1px solid var(--border)', borderBottom:'1px solid var(--border)'}}>
          <div className="container" style={{padding:'2.5rem 0'}}>
            <h2 style={{fontSize:'1.8rem', marginBottom:'1.2rem'}}>Comment ça marche</h2>
            <div className="grid grid-3">
              {[
                {n:'1', t:'Créez votre compte', d:'Inscription simple, vérification d\'identité et profil sécurisé.'},
                {n:'2', t:'Demandez un montant', d:'Choisissez le montant et la durée. Le coût total est affiché avant acceptation.'},
                {n:'3', t:'Remboursez en confiance', d:'Suivez votre échéancier, recevez des rappels et consultez vos reçus.'},
              ].map(s => (
                <div key={s.n} style={{padding:'.5rem'}}>
                  <div style={{width:34,height:34,borderRadius:999,background:'var(--brand)', color:'white', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:700}}>{s.n}</div>
                  <h3 style={{margin:'.8rem 0 .35rem'}}>{s.t}</h3>
                  <p className="muted" style={{margin:0, lineHeight:1.7}}>{s.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="container" style={{padding:'2.5rem 0'}}>
          <div className="grid grid-3">
            <div className="card" style={{padding:'1.25rem'}}><Shield color="var(--brand)" /><h3>Contrôle & sécurité</h3><p className="muted">RLS, RBAC, audit des actions sensibles, principe du moindre privilège.</p></div>
            <div className="card" style={{padding:'1.25rem'}}><BarChart3 color="var(--brand)" /><h3>Scoring transparent</h3><p className="muted">Règles explicables, limites configurables, révision humaine des cas sensibles.</p></div>
            <div className="card" style={{padding:'1.25rem'}}><Wallet color="var(--brand)" /><h3>Grand livre comptable</h3><p className="muted">Écritures en partie double, traçabilité, rapprochement et intégrité des montants.</p></div>
          </div>
        </section>
      </main>

      <footer style={{borderTop:'1px solid var(--border)', padding:'2rem 0', marginTop:'1rem', background:'rgba(246,248,247,.88)'}}>
        <div className="container" style={{display:'flex', justifyContent:'space-between', gap:'1rem', flexWrap:'wrap'}}>
          <div>
            <div style={{fontWeight:800, marginBottom:'.3rem'}}>KREDO</div>
            <p className="muted" style={{margin:0, fontSize:'.9rem'}}>Microcrédit & services financiers — Haïti (HTG)</p>
          </div>
          <p className="muted" style={{margin:0, fontSize:'.85rem', maxWidth:520}}>
            KREDO ne doit pas être présenté comme agréé sans autorisation. Les fonctionnalités financières réelles restent désactivées jusqu&apos;aux validations réglementaires et partenariats.
          </p>
        </div>
      </footer>
      </div>
    </div>
  );
}
