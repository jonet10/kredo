import { NextResponse } from "next/server";
import { getAuthContext, unauthorized, forbidden, isStaff } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!isStaff(ctx)) return forbidden();
  const admin = createAdminClient();
  const { data, error } = await admin.from("companies").select("*, members:company_members(count), kyc:company_kyc(status,created_at)").order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ companies: data ?? [] });
}
