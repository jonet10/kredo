import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { checkRateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  phone: z.string().regex(/^\+509\s?[0-9]{8}$/, "Numéro haïtien +509 attendu"),
  operator: z.enum(["digicel", "natcom"]),
  productType: z.enum(["airtime", "data_bundle"]).default("airtime"),
  amount: z.number().int().min(50).max(5000),
  idempotencyKey: z.string().min(8).max(128),
});

/** Sandbox simulation only. FEATURE_TELECOM_REAL is OFF: no operator API calls. */
export async function POST(request: NextRequest) {
  const rate = checkRateLimit(request, "telecom", 8, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }
  const supabase = await createClient();
  const { data: provider } = await supabase.from("telecom_providers").select("id").eq("code", "sandbox_telco").maybeSingle();
  const reference = `SANDBOX-TEL-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const { data, error } = await supabase
    .from("telecom_transactions")
    .insert({
      user_id: ctx.userId,
      provider_id: provider?.id ?? null,
      phone_number: parsed.data.phone,
      operator: parsed.data.operator,
      product_type: parsed.data.productType,
      amount: parsed.data.amount,
      fee_amount: 0,
      total_due: parsed.data.amount,
      status: "succeeded",
      reference,
      idempotency_key: parsed.data.idempotencyKey,
      metadata: { sandbox: true, delivered: false, note: "Simulation only — no real top-up" },
    })
    .select("id, reference, amount, status, created_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({
    ...data,
    sandbox: true,
    notice: "Simulation enregistrée. Aucune recharge réelle effectuée auprès de Digicel ou Natcom.",
  });
}
