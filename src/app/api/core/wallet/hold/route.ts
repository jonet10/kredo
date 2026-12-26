import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createClient } from "@/lib/supabase/server";
import { assertSameOrigin, coreRateLimit } from "@/lib/core/security";

const schema = z.object({
  walletId: z.string().uuid(),
  amount: z.number().int().min(1),
  reason: z.string().min(3).max(200),
  idempotencyKey: z.string().min(8).max(128),
});

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const rate = await coreRateLimit(request, "wallet_hold", 10, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("core_wallet_hold", {
    p_wallet_id: parsed.data.walletId,
    p_amount: parsed.data.amount,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_reason: parsed.data.reason,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
