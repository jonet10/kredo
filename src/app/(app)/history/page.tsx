"use client";
import { useEffect, useState } from "react";
import { Card, StatusBadge } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession, apiFetch } from "@/lib/client/use-session";
import { formatHTG } from "@/lib/domain/money";

interface AppRow {
  id: string; amount: number; fee_amount: number; total_repayable: number;
  status: string; created_at: string; decision_reason: string | null;
  credit_products?: { name: string } | null;
}

export default function HistoryPage() {
  const { session, loading } = useSession();
  const [apps, setApps] = useState<AppRow[]>([]);

  useEffect(() => {
    if (session) apiFetch<{ applications: AppRow[] }>("/api/loans/applications")
      .then(d => setApps(d.applications ?? [])).catch(() => {});
  }, [session]);

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;

  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <h1 style={{margin:0, fontSize:'1.8rem'}}>Historique des demandes</h1>
      <Card><div style={{padding:'1.25rem'}}>
        {apps.length === 0 ? <p className="muted">Aucune demande enregistrée.</p> :
          <table className="table"><thead><tr><th>Date</th><th>Produit</th><th>Capital</th><th>Total dû</th><th>Statut</th><th>Motif</th></tr></thead><tbody>
            {apps.map(a => <tr key={a.id}>
              <td>{a.created_at.slice(0,10)}</td>
              <td>{a.credit_products?.name ?? "—"}</td>
              <td>{formatHTG(a.amount)}</td>
              <td>{formatHTG(a.total_repayable)}</td>
              <td><StatusBadge status={a.status.toUpperCase()}/></td>
              <td className="muted" style={{fontSize:'.84rem'}}>{a.decision_reason ?? "—"}</td>
            </tr>)}
          </tbody></table>}
      </div></Card>
    </div>
  );
}
