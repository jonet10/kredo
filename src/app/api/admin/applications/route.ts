import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, hasPermission, forbidden, unauthorized, isStaff } from "@/lib/server/auth";

const reviewSchema = z.object({
  applicationId: z.string().uuid(),
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().min(5).max(500),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!isStaff(ctx)) return forbidden("loans.read");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("credit_applications")
    .select("*, profiles!credit_applications_user_id_fkey(full_name, email), credit_products(code, name)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ applications: data ?? [] });
}

export async function POST(request: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "loans.approve")) return forbidden("loans.approve");
  const body = await request.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("review_credit_application", {
    p_application_id: parsed.data.applicationId,
    p_decision: parsed.data.decision,
    p_reason: parsed.data.reason,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ...data, human_review: true, sandbox: true });
}
