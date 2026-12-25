import { NextResponse } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();

  const [profile, limit, wallet, kyc] = await Promise.all([
    admin.from("profiles").select("id, full_name, email, phone, language, status, city, department, created_at").eq("id", ctx.userId).maybeSingle(),
    admin.from("credit_limits").select("level, max_amount, available_amount, outstanding_amount").eq("user_id", ctx.userId).maybeSingle(),
    admin.from("wallets").select("currency, available_balance, pending_balance, borrowed_balance, repaid_balance").eq("user_id", ctx.userId).maybeSingle(),
    admin.from("identity_verifications").select("id, status, document_type, submitted_at, rejection_reason").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  return NextResponse.json({
    user: { id: ctx.userId, email: ctx.email },
    roles: ctx.roles,
    permissions: ctx.permissions,
    profile: profile.data,
    creditLimit: limit.data,
    wallet: wallet.data,
    kyc: kyc.data,
    demoMode: false,
  });
}
