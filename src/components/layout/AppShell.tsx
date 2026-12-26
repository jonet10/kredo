"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSession } from "@/lib/client/use-session";

type NavItem = { href: string; label: string };
type NavGroup = { label: string; href?: string; items?: NavItem[] };

const clientNav: NavGroup[] = [
  { label: "Accueil", href: "/dashboard" },
  { label: "Crédit", items: [
    { href: "/apply", label: "Demander un microcrédit" },
    { href: "/loans", label: "Mes prêts" },
    { href: "/score", label: "Mon score" },
    { href: "/disputes", label: "Litiges" },
  ]},
  { label: "Business", href: "/business" },
  { label: "Argent", items: [
    { href: "/wallet", label: "Portefeuille" },
    { href: "/telecom", label: "Télécom (sandbox)" },
    { href: "/history", label: "Historique" },
  ]},
  { label: "Compte", items: [
    { href: "/notifications", label: "Notifications" },
    { href: "/profile", label: "Profil & KYC" },
    { href: "/support", label: "Assistance" },
  ]},
];

const staffNav: NavGroup[] = [
  { label: "Vue d'ensemble", href: "/admin" },
  { label: "Clients & Crédit", items: [
    { href: "/admin/users", label: "Utilisateurs" },
    { href: "/admin/companies", label: "Entreprises" },
    { href: "/admin/products", label: "Produits crédit" },
    { href: "/admin/telecom-offers", label: "Offres télécom" },
    { href: "/admin/fee-rules", label: "Frais & règles" },
    { href: "/admin/limits", label: "Limites clients" },
    { href: "/admin/scores", label: "Scores" },
    { href: "/admin/disputes", label: "Litiges" },
  ]},
  { label: "Système", items: [
    { href: "/admin/modules", label: "Modules" },
    { href: "/admin/finance", label: "Finance" },
    { href: "/admin/audit", label: "Audit" },
  ]},
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, loading, isStaff } = useSession();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setOpenGroup(null); setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.nav-group')) setOpenGroup(null);
    }
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const nav = isStaff ? staffNav : clientNav;
  const staffRoles = ["admin", "credit_agent", "finance_manager", "support_agent"];
  const activeRole = session?.roles?.find((r) => staffRoles.includes(r)) ?? session?.roles?.[0];

  const isActive = (href?: string, items?: NavItem[]) => {
    if (href) return pathname === href;
    return !!items?.some((i) => pathname === i.href || pathname.startsWith(i.href + "/"));
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ background: "white", borderBottom: "1px solid var(--border)", position: "sticky", top: 0, zIndex: 40 }}>
        <div className="container" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: ".75rem 0", gap: ".75rem" }}>
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: ".55rem", flexShrink: 0 }}>
            <img src="/Logo.png" alt="KREDO - Microcrédit • Confiance • Impact" style={{ height: 34, width: "auto", display: "block" }} />
          </Link>

          <button className="btn btn-outline mobile-nav-toggle" aria-label="Menu" onClick={() => setMobileOpen((v) => !v)} style={{ padding: ".45rem .65rem" }}>
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          <nav className={`main-nav ${mobileOpen ? "open" : ""}`}>
            {!loading && nav.map((group) => {
              const active = isActive(group.href, group.items);
              if (!group.items) {
                return (
                  <Link key={group.label} href={group.href!} className={`nav-link ${active ? "active" : ""}`}>
                    {group.label}
                  </Link>
                );
              }
              const open = openGroup === group.label;
              return (
                <div key={group.label} className="nav-group">
                  <button type="button" className={`nav-link nav-group-trigger ${active ? "active" : ""}`} onClick={() => setOpenGroup(open ? null : group.label)} aria-expanded={open}>
                    <span>{group.label}</span>
                    <ChevronDown size={15} style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform .15s" }} />
                  </button>
                  <div className={`nav-dropdown ${open ? "open" : ""}`}>
                    {group.items.map((item) => (
                      <Link key={item.href} href={item.href} className={`nav-dropdown-item ${(pathname === item.href || pathname.startsWith(item.href + "/")) ? "active" : ""}`}>
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="mobile-nav-meta">
              {session && <div className="muted" style={{ fontSize: ".82rem", padding: ".5rem .25rem" }}>{session.profile?.full_name || session.user.email} <span className="badge">{activeRole}</span></div>}
              <button className="btn btn-outline" style={{ width: "100%" }} onClick={logout}>Déconnexion</button>
            </div>
          </nav>

          <div className="desktop-nav-meta" style={{ display: "flex", alignItems: "center", gap: ".7rem", flexShrink: 0 }}>
            {session && <span className="muted" style={{ fontSize: ".82rem" }}>{session.profile?.full_name || session.user.email} <span className="badge">{activeRole}</span></span>}
            <button className="btn btn-outline" style={{ padding: ".45rem .8rem", fontSize: ".85rem" }} onClick={logout}>Déconnexion</button>
          </div>
        </div>
      </header>
      <div style={{ background: "#fff8e6", borderBottom: "1px solid #f0dfae", color: "#6d4d00", fontSize: ".82rem", padding: ".45rem 0" }}>
        <div className="container"><strong>MODE SANDBOX</strong> - Données réelles en base Supabase, mais aucun fonds réel déplacé et aucune intégration opérateur/paiement active.</div>
      </div>
      <main className="container" style={{ padding: "1.25rem 0 3rem" }}>{children}</main>
    </div>
  );
}
