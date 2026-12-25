"use client";
import { useEffect, useState } from "react";
import { Card, StatCard } from "@/components/ui/primitives";
import { AuthRequired } from "@/components/ui/AuthRequired";
import { useSession } from "@/lib/client/use-session";
import { createClient } from "@/lib/supabase/client";
import { formatHTG } from "@/lib/domain/money";

interface WalletTx {
  id: string; type: string; direction: string; amount: number; reference: string | null; created_at: string;
}

export default function WalletPage() {
  const { session, loading } = useSession();
  const [txs, setTxs] = useState<WalletTx[]>([]);

  useEffect(() => {
    if (!session) return;
    (async () => {
      const { data } = await createClient()
        .from("wallet_transactions")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      setTxs((data as WalletTx[]) ?? []);
    })().catch(() => {});
  }, [session]);

  if (loading) return <p className="muted">Chargement...</p>;
  if (!session) return <AuthRequired/>;
  const w = session.wallet;

  return (
    <div style={{display:'grid', gap:'1.4rem'}}>
      <div><h1 style={{margin:0, fontSize:'1.8rem'}}>Portefeuille (suivi interne)</h1><p className="muted" style={{margin:'.3rem 0 0'}}>Suivi comptable interne uniquement : aucune garde de fonds ni dépôt client sans autorisation réglementaire.</p></div>
      <div className="badge amber" style={{width:'fit-content'}}>Fonds réellement disponibles: {formatHTG(0)} • Aucun dépôt actif</div>
      <div className="grid grid-3">
        <StatCard label="Solde disponible" value={formatHTG(w?.available_balance ?? 0)} hint="Suivi interne, non custodial"/>
        <StatCard label="Emprunt en cours" value={formatHTG(w?.borrowed_balance ?? 0)}/>
        <StatCard label="Total remboursé" value={formatHTG(w?.repaid_balance ?? 0)}/>
      </div>
      <Card><div style={{padding:'1.25rem'}}>
        <h2 style={{margin:'0 0 .8rem', fontSize:'1.1rem'}}>Mouvements enregistrés</h2>
        {txs.length === 0 ? <p className="muted">Aucun mouvement pour le moment.</p> :
          <table className="table"><thead><tr><th>Date</th><th>Type</th><th>Référence</th><th>Montant</th></tr></thead><tbody>
            {txs.map(t => <tr key={t.id}><td>{t.created_at.slice(0,10)}</td><td>{t.type}</td><td className="muted">{t.reference?.slice(0,24) ?? "—"}</td><td>{formatHTG(t.amount)}</td></tr>)}
          </tbody></table>}
      </div></Card>
    </div>
  );
}
