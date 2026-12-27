import { NextResponse } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("telecom_offers")
    .select("*, provider:telecom_providers(code,name,is_active,is_sandbox)")
    .eq("is_active", true)
    .order("amount_htg");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ offers: data ?? [], sandbox: true, notice: "Offres sandbox uniquement. Aucune livraison opérateur réelle." });
}
