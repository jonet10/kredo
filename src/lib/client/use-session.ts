"use client";
import { useCallback, useEffect, useState } from "react";

export interface SessionData {
  user: { id: string; email: string | null };
  roles: string[];
  permissions: string[];
  profile: {
    id: string;
    full_name: string | null;
    email: string | null;
    phone: string | null;
    language: string;
    status: string;
    city: string | null;
    department: string | null;
  } | null;
  creditLimit: { level: number; max_amount: number; available_amount: number; outstanding_amount: number } | null;
  wallet: { currency: string; available_balance: number; pending_balance: number; borrowed_balance: number; repaid_balance: number } | null;
  kyc: { id: string; status: string; document_type: string | null; submitted_at: string | null; rejection_reason: string | null } | null;
}

export function useSession() {
  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      if (res.status === 401) {
        setSession(null);
        setError(null);
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur de chargement de session");
      setSession(data as SessionData);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur réseau");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/me", { cache: "no-store" });
        if (!active) return;
        if (res.status === 401) {
          setSession(null);
          setError(null);
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Erreur de chargement de session");
        setSession(data as SessionData);
        setError(null);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Erreur réseau");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const roles = session?.roles ?? [];
  const isStaff = roles.some((r) => ["admin", "credit_agent", "finance_manager"].includes(r));
  const hasPermission = (code: string) => roles.includes("admin") || (session?.permissions ?? []).includes(code);

  return { session, loading, error, refresh, roles, isStaff, hasPermission };
}

export async function apiFetch<T = Record<string, unknown>>(
  path: string,
  method: "GET" | "POST" = "GET",
  body?: unknown
): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Erreur HTTP ${res.status}`);
  return data as T;
}
