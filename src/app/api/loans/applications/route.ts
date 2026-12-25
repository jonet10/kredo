import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, hasPermission, forbidden, unauthorized, isStaff } from "@/lib/server/auth";
import { checkRateLimit } from "@/lib/server/rate-limit";

const submitSchema = z.object({
  productCode: z.string().regex(/^[A-Z0-9_]{3,50}$/),
  amount: z.number().int().min(250).max(5000),
  termDays: z.number().int().min(1).max(365),
  purpose: z.string().max(300).optional(),
  idempotencyKey: z.string().min(8).max(128),
  acceptedTerms: z.literal(true),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const supabase = await createClient();
  let query = supabase
    .from("credit_applications")
    .select("*, credit_products(code, name)")
    .order("created_at", { ascending: false })
    .limit(50);
  if (!isStaff(ctx)) query = query.eq("user_id", ctx.userId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ applications: data ?? [] });
}

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(request, "applications", 10, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "loans.apply")) return forbidden("loans.apply");

  const body = await request.json().catch(() => null);
  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }

  // Scoring is computed entirely in PostgreSQL from verified DB state, never from client input.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_credit_application", {
    p_product_code: parsed.data.productCode,
    p_amount: parsed.data.amount,
    p_term_days: parsed.data.termDays,
    p_purpose: parsed.data.purpose ?? null,
    p_idempotency_key: parsed.data.idempotencyKey,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ...data, sandbox: true, notice: "Décision assistée par règles explicables, révision humaine requise. Aucun fonds réel." });
}
