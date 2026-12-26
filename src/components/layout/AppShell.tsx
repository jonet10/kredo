"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useSession } from "@/lib/client/use-session";

const clientNav = [
  { href: "/dashboard", label: "Accueil" },
  { href: "/apply", label: "Microcrédit" },
  { href: "/business", label: "Business" },
  { href: "/loans", label: "Mes prêts" },
  { href: "/wallet", label: "Portefeuille" },
  { href: "/telecom", label: "Télécom" },
  { href: "/score", label: "Score" },
  { href: "/disputes", label: "Litiges" },
  { href: "/history", label: "Historique" },
  { href: "/notifications", label: "Notifications" },
  { href: "/profile", label: "Profil" },
  { href: "/support", label: "Assistance" },
];
const staffNav = [
  { href: "/admin", label: "Back-office" },
  { href: "/admin/users", label: "Utilisateurs" },
  { href: "/admin/companies", label: "Entreprises" },
  { href: "/admin/products", label: "Produits" },
  { href: "/admin/scores", label: "Scores" },
  { href: "/admin/disputes", label: "Litiges" },
  { href: "/admin/modules", label: "Modules" },
  { href: "/admin/finance", label: "Finance" },
  { href: "/admin/audit", label: "Audit" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, loading, isStaff } = useSession();

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const nav = isStaff ? staffNav : clientNav;
  const staffRoles = ["admin", "credit_agent", "finance_manager", "support_agent"];
  const activeRole = session?.roles?.find((r) => staffRoles.includes(r)) ?? session?.roles?.[0];

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ background: "white", borderBottom: "1px solid var(--border)" }}>
        <div className="container" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: ".85rem 0", gap: "1rem", flexWrap: "wrap" }}>
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: ".55rem" }}>
            <img src="/Logo.png" alt="KREDO - Microcrédit • Confiance • Impact" style={{ height: 34, width: "auto", display: "block" }} />
          </Link>
          <nav style={{ display: "flex", gap: ".25rem", flexWrap: "wrap", minHeight: 36, overflowX: "auto", maxWidth: "100%" }}>
            {!loading && nav.map((item) => (
              <Link key={item.href} href={item.href} style={{
                padding: ".45rem .7rem", borderRadius: 8, fontSize: ".86rem", fontWeight: 600, whiteSpace: "nowrap",
                background: pathname === item.href ? "var(--brand-soft)" : "transparent",
                color: pathname === item.href ? "var(--brand)" : "#385048",
              }}>{item.label}</Link>
            ))}
          </nav>
          <div style={{ display: "flex", alignItems: "center", gap: ".7rem", flexWrap: "wrap" }}>
            {session && <span className="muted" style={{ fontSize: ".82rem" }}>{session.profile?.full_name || session.user.email} <span className="badge">{activeRole}</span></span>}
            <button className="btn btn-outline" style={{ padding: ".45rem .8rem", fontSize: ".85rem" }} onClick={logout}>Déconnexion</button>
          </div>
        </div>
      </header>
      <div style={{ background: "#fff8e6", borderBottom: "1px solid #f0dfae", color: "#6d4d00", fontSize: ".82rem", padding: ".45rem 0" }}>
        <div className="container"><strong>MODE SANDBOX</strong> - Données réelles en base Supabase, mais aucun fonds réel déplacé et aucune intégration opérateur/paiement active.</div>
      </div>
      <main className="container" style={{ padding: "1.75rem 0 3rem" }}>{children}</main>
    </div>
  );
}
