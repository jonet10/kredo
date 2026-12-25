import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, unauthorized, isStaff } from "@/lib/server/auth";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const supabase = await createClient();
  let query = supabase
    .from("loans")
    .select("*, loan_schedules(*), loan_payments(reference, amount, status, received_at, reconciled_at, external_reference)")
    .order("created_at", { ascending: false })
    .limit(50);
  if (!isStaff(ctx)) query = query.eq("user_id", ctx.userId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ loans: data ?? [] });
}
