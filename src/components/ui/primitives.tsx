import type { ReactNode } from "react";
import { clsx } from "clsx";

export function Card({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <div className={clsx("card", className)} style={style}>{children}</div>;
}

export function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card" style={{padding:"1rem 1.1rem"}}>
      <div className="muted" style={{fontSize:".82rem", marginBottom:".35rem"}}>{label}</div>
      <div style={{fontSize:"1.7rem", fontWeight:800, lineHeight:1.1}}>{value}</div>
      {hint && <div className="muted" style={{fontSize:".78rem", marginTop:".45rem"}}>{hint}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, {label:string; cls:string}> = {
    ACTIVE: {label:"Actif", cls:"green"},
    REPAID: {label:"Remboursé", cls:"green"},
    APPROVED: {label:"Approuvé", cls:"green"},
    ACCEPTED: {label:"Accepté", cls:"green"},
    DISBURSED: {label:"Décaissé (sandbox)", cls:"green"},
    CANCELLED: {label:"Annulé", cls:""},
    SUBMITTED: {label:"Soumise", cls:"amber"},
    UNDER_REVIEW: {label:"En examen", cls:"amber"},
    PENDING: {label:"En attente", cls:"amber"},
    DISBURSEMENT_PENDING: {label:"Décaissement en attente", cls:"amber"},
    PARTIALLY_REPAID: {label:"Partiellement remboursé", cls:"amber"},
    OVERDUE: {label:"En retard", cls:"red"},
    DEFAULTED: {label:"En défaut", cls:"red"},
    REJECTED: {label:"Refusé", cls:"red"},
    FAILED: {label:"Échoué", cls:"red"},
  };
  const v = map[status] || {label: status, cls:""};
  return <span className={`badge ${v.cls}`}>{v.label}</span>;
}
