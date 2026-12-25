import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { checkRateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  loanId: z.string().uuid(),
  amount: z.number().int().positive(),
  idempotencyKey: z.string().min(8).max(128),
  reconciliationReference: z.string().min(4).max(128),
});

/**
 * Sandbox repayment only. Never marks a real payment successful without a
 * verified provider confirmation/reconciliation (real collection flag is OFF).
 */
export async function POST(request: NextRequest) {
  const rate = checkRateLimit(request, "repay", 10, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sandbox_repay_loan", {
    p_loan_id: parsed.data.loanId,
    p_amount: parsed.data.amount,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_reconciliation_reference: parsed.data.reconciliationReference,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ...data, sandbox: true, notice: "Remboursement simulé et rapproché en sandbox. Aucun fonds réel déplacé." });
}
