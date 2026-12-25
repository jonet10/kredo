import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, hasPermission, forbidden, unauthorized } from "@/lib/server/auth";

const schema = z.object({
  loanId: z.string().uuid(),
  idempotencyKey: z.string().min(8).max(128),
});

export async function POST(request: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "loans.disburse")) return forbidden("loans.disburse");
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sandbox_disburse_loan", {
    p_loan_id: parsed.data.loanId,
    p_idempotency_key: parsed.data.idempotencyKey,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ...data, notice: "Décaissement sandbox uniquement. Aucun fonds réel." });
}
