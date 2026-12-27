import { NextResponse } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();
  const [products, telecomOffers, scoreLevels, feeRules] = await Promise.all([
    admin.from("credit_products").select("*").eq("is_active", true).order("category").order("min_amount"),
    admin.from("telecom_offers").select("*, provider:telecom_providers(code,name,is_active,is_sandbox)").eq("is_active", true).order("amount_htg"),
    admin.from("score_levels").select("*").order("level"),
    admin.from("fee_rules").select("*").eq("is_active", true).order("module"),
  ]);
  return NextResponse.json({
    products: products.data ?? [],
    telecomOffers: telecomOffers.data ?? [],
    scoreLevels: scoreLevels.data ?? [],
    feeRules: feeRules.data ?? [],
  });
}
