import { NextResponse } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODULE_REGISTRY } from "@/lib/core/modules";
import { normalizeLang } from "@/lib/core/i18n";
import { HTG_PER_USD_DEFAULT } from "@/lib/core/currency";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();

  const [profile, limit, wallet, kyc, score, companies, settings] = await Promise.all([
    admin.from("profiles").select("id, full_name, email, phone, language, status, city, department, created_at").eq("id", ctx.userId).maybeSingle(),
    admin.from("credit_limits").select("level, max_amount, available_amount, outstanding_amount").eq("user_id", ctx.userId).maybeSingle(),
    admin.from("wallets").select("currency, available_balance, pending_balance, borrowed_balance, repaid_balance").eq("user_id", ctx.userId).maybeSingle(),
    admin.from("identity_verifications").select("id, status, document_type, submitted_at, rejection_reason").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("credit_scores").select("id, score, level, risk_level, recommended_decision, reasons, factors, calculated_at, model_version").eq("user_id", ctx.userId).order("calculated_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("company_members").select("role, companies(id,name,status,kyc_status)").eq("user_id", ctx.userId).eq("is_active", true).limit(20),
    admin.from("system_settings").select("key,value").in("key", ["feature_flags", "usd_display_rate", "require_admin_mfa"]).limit(10),
  ]);

  const settingsMap = new Map<string, unknown>();
  for (const row of settings.data ?? []) settingsMap.set(row.key as string, (row as { value: unknown }).value);
  const flags = (settingsMap.get("feature_flags") as Record<string, boolean> | undefined) ?? {};
  const usdRate = Number((settingsMap.get("usd_display_rate") as { htg_per_usd?: number } | undefined)?.htg_per_usd ?? HTG_PER_USD_DEFAULT);
  const requireAdminMfa = Boolean((settingsMap.get("require_admin_mfa") as { enabled?: boolean } | undefined)?.enabled);

  const modules = MODULE_REGISTRY.map((m) => {
    const flagKey = `FEATURE_${m.code.toUpperCase()}_ENABLED`;
    const enabledByFlag = flags[flagKey];
    // Sandbox module stays sandbox (visible but not "real") unless explicitly unavailable.
    const status = m.status === "sandbox"
      ? (enabledByFlag === false ? "unavailable" : "sandbox")
      : (enabledByFlag === false ? "unavailable" : m.status);
    return { ...m, status };
  });

  return NextResponse.json({
    user: { id: ctx.userId, email: ctx.email },
    roles: ctx.roles,
    permissions: ctx.permissions,
    profile: profile.data,
    creditLimit: limit.data,
    wallet: wallet.data,
    kyc: kyc.data,
    score: score.data,
    companies: (companies.data ?? []).map((m) => ({
      role: (m as { role: string }).role,
      company: (m as { companies: unknown }).companies,
    })),
    modules,
    mfaRequired: requireAdminMfa && ctx.roles.includes("admin"),
    displayCurrency: { default: "HTG", secondary: "USD", htgPerUsd: Number.isFinite(usdRate) && usdRate > 0 ? usdRate : HTG_PER_USD_DEFAULT },
    language: normalizeLang((profile.data as { language?: unknown } | null)?.language),
    demoMode: false,
  });
}
