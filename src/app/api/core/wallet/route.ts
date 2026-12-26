import { NextResponse } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();
  const [wallet, tx] = await Promise.all([
    admin.from("wallets").select("*").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
    admin.from("wallet_transactions").select("*").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(50),
  ]);
  return NextResponse.json({ wallets: wallet.data ?? [], transactions: tx.data ?? [] });
}
