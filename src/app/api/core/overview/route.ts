import { NextResponse } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODULE_REGISTRY } from "@/lib/core/modules";
import { HTG_PER_USD_DEFAULT } from "@/lib/core/currency";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();

  const [wallets, loans, score, tx, notifications, repayments, companies, settings] = await Promise.all([
    admin.from("wallets").select("*").eq("user_id", ctx.userId).limit(10),
    admin.from("loans").select("id,status,principal,fee_amount,penalty_amount,total_due,total_paid,outstanding_amount,due_date,disbursed_at").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
    admin.from("credit_scores").select("*").eq("user_id", ctx.userId).order("calculated_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("wallet_transactions").select("id,type,direction,amount,fee_amount,reference,created_at,description").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
    admin.from("notifications").select("id,title,body,status,created_at,event_type").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
    admin.from("loan_schedules").select("id,loan_id,installment_no,due_date,total_due,penalty_due,principal_paid,fee_paid,penalty_paid,status").in("status", ["due", "partial", "late"]).order("due_date", { ascending: true }).limit(10),
    admin.from("company_members").select("role, companies(id,name,status,kyc_status,outstanding_amount,credit_limit_max)").eq("user_id", ctx.userId).eq("is_active", true).limit(10),
    admin.from("system_settings").select("key,value").in("key", ["feature_flags", "usd_display_rate"]).limit(5),
  ]);

  const settingsMap = new Map<string, unknown>();
  for (const row of settings.data ?? []) settingsMap.set((row as { key: string }).key, (row as { value: unknown }).value);
  const flags = (settingsMap.get("feature_flags") as Record<string, boolean> | undefined) ?? {};
  const usdRate = Number((settingsMap.get("usd_display_rate") as { htg_per_usd?: number } | undefined)?.htg_per_usd ?? HTG_PER_USD_DEFAULT);

  const modules = MODULE_REGISTRY.map((m) => {
    const flagKey = `FEATURE_${m.code.toUpperCase()}_ENABLED`;
    const enabledByFlag = flags[flagKey];
    const status = m.status === "sandbox" ? (enabledByFlag === false ? "unavailable" : "sandbox") : (enabledByFlag === false ? "unavailable" : m.status);
    return { ...m, status };
  });

  return NextResponse.json({
    wallets: wallets.data ?? [],
    loans: loans.data ?? [],
    score: score.data,
    recentTransactions: tx.data ?? [],
    notifications: notifications.data ?? [],
    upcomingRepayments: repayments.data ?? [],
    companies: (companies.data ?? []).map((m) => ({ role: (m as { role: string }).role, company: (m as { companies: unknown }).companies })),
    modules,
    displayCurrency: { default: "HTG", secondary: "USD", htgPerUsd: Number.isFinite(usdRate) && usdRate > 0 ? usdRate : HTG_PER_USD_DEFAULT },
  });
}
