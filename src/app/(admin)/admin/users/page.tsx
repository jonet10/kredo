"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { formatHTG } from "@/lib/domain/money";

interface UsersResponse {
  profiles: Array<{ id: string; full_name: string | null; email: string | null; phone: string | null; status: string; created_at: string }>;
  verifications: Array<{ id: string; user_id: string; status: string; document_type: string; submitted_at: string | null }>;
  creditLimits: Array<{ user_id: string; level: number; max_amount: number; available_amount: number; outstanding_amount: number }>;
  roleAssignments: Array<{ user_id: string; user_roles?: { name: string } | Array<{ name: string }> }>;
}

export default function AdminUsersPage() {
  const { session, loading, hasPermission } = useSession();
  const [data, setData] = useState<UsersResponse | null>(null);
  const [error, setError] = useState("");

  const canRead = Boolean(session && (session.roles.includes("admin") || session.permissions.includes("users.read")));
  useEffect(() => {
    if (!canRead) return;
    (async () => {
      try { setData(await apiFetch<UsersResponse>("/api/admin/users")); }
      catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    })();
  }, [canRead]);

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired title="Accès réservé"/>;
  if (!hasPermission("users.read")) return <div className="card" style={{padding:'1.25rem'}}>Accès refusé : permission <code>users.read</code> requise.</div>;
  if (error) return <p className="badge red">{error}</p>;
  if (!data) return <p className="muted">Chargement...</p>;

  const latestKyc = (userId: string) => data.verifications.find(v => v.user_id === userId);
  const limit = (userId: string) => data.creditLimits.find(l => l.user_id === userId);
  const roles = (userId: string) => data.roleAssignments.filter(r => r.user_id === userId).map(r => {
    const role = Array.isArray(r.user_roles) ? r.user_roles[0] : r.user_roles;
    return role?.name ?? "";
  }).join(", ");
  const activeKyc = data.profiles.filter(p => latestKyc(p.id)?.status === "approved").length;

  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <h1 style={{margin:0, fontSize:'1.8rem'}}>Gestion des utilisateurs & KYC</h1>
      <div className="grid grid-3">
        <Card><div style={{padding:'1.1rem'}}><div className="muted">Comptes enregistrés</div><strong style={{fontSize:'1.5rem'}}>{data.profiles.length}</strong></div></Card>
        <Card><div style={{padding:'1.1rem'}}><div className="muted">KYC approuvé</div><strong style={{fontSize:'1.5rem'}}>{activeKyc}</strong></div></Card>
        <Card><div style={{padding:'1.1rem'}}><div className="muted">Comptes actifs</div><strong style={{fontSize:'1.5rem'}}>{data.profiles.filter(p=>p.status==='active').length}</strong></div></Card>
      </div>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.1rem'}}>Dossiers clients (Supabase)</h2>
        <table className="table"><thead><tr><th>Utilisateur</th><th>Rôles</th><th>KYC</th><th>Niveau / Limite</th><th>Encours</th></tr></thead><tbody>
          {data.profiles.map(p => {
            const k = latestKyc(p.id);
            const l = limit(p.id);
            return <tr key={p.id}>
              <td>{p.full_name ?? "—"}<div className="muted" style={{fontSize:'.82rem'}}>{p.email ?? ""}</div></td>
              <td className="muted" style={{fontSize:'.84rem'}}>{roles(p.id)}</td>
              <td><span className={`badge ${k?.status === "approved" ? "green" : "amber"}`}>{k?.status ?? "non soumis"}</span></td>
              <td>Niveau {l?.level ?? 1} • {formatHTG(l?.max_amount ?? 0)}</td>
              <td>{formatHTG(l?.outstanding_amount ?? 0)}</td>
            </tr>;
          })}
        </tbody></table>
        <p className="muted" style={{fontSize:'.85rem', marginTop:'.8rem'}}>La suspension, la revue KYC et les changements de limite sont des opérations sensibles : elles nécessitent des RPC dédiées avec journal d&apos;audit et MFA administrateur avant mise en production.</p>
      </div></Card>
    </div>
  );
}
