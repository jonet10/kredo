import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { coreRateLimit } from "@/lib/core/security";

const schema = z.object({
  phone: z.string().regex(/^\+509\s?[0-9]{8}$/, "Numéro haïtien +509 attendu"),
  operator: z.enum(["digicel", "natcom"]),
  productType: z.enum(["airtime", "data_bundle", "mixed"]).default("airtime"),
  amount: z.number().int().min(1).max(50000),
  idempotencyKey: z.string().min(8).max(128),
  offerCode: z.string().min(3).max(64).optional(),
});

/**
 * Sandbox telecom order. Delegates to core_telecom_order RPC (idempotent, ledger/wallet tracked).
 * No real operator API call and no real delivery confirmation.
 */
export async function POST(request: NextRequest) {
  const rate = await coreRateLimit(request, "telecom", 8, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }

  // Contrôle de cohérence numéro / opérateur sélectionné (sandbox).
  const digits = parsed.data.phone.replace(/\D/g, "");
  const prefix = digits.slice(3, 5);
  if (parsed.data.operator === "digicel" && !["34", "37"].includes(prefix)) {
    return NextResponse.json({ error: "Numéro non cohérent avec Digicel (34/37)." }, { status: 400 });
  }
  if (parsed.data.operator === "natcom" && !["38", "39"].includes(prefix)) {
    return NextResponse.json({ error: "Numéro non cohérent avec Natcom (38/39)." }, { status: 400 });
  }

  const admin = createAdminClient();
  let offerCode = parsed.data.offerCode;
  let offerProvider = "sandbox_telco";
  if (!offerCode) {
    // 1) Offre dédiée à l'opérateur si existante, 2) repli sur le catalogue sandbox partagé.
    for (const providerCode of [parsed.data.operator, "sandbox_telco"]) {
      const { data: offer } = await admin
        .from("telecom_offers")
        .select("code, provider:telecom_providers!inner(code)")
        .eq("offer_type", parsed.data.productType)
        .eq("amount_htg", parsed.data.amount)
        .eq("is_active", true)
        .eq("provider.code", providerCode)
        .limit(1)
        .maybeSingle();
      const row = offer as { code?: string; provider?: { code?: string } } | null;
      if (row?.code) { offerCode = row.code; offerProvider = row.provider?.code ?? providerCode; break; }
    }
  }
  if (!offerCode) {
    return NextResponse.json({ error: "Aucune offre sandbox active ne correspond à cette demande." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("core_telecom_order", {
    p_offer_code: offerCode,
    p_phone: parsed.data.phone,
    p_operator: offerProvider,
    p_idempotency_key: parsed.data.idempotencyKey,
  });
  if (error) return NextResponse.json({ error: error.message, code: error.code, details: error.details, hint: error.hint }, { status: 400 });

  const result = (data ?? {}) as Record<string, unknown>;
  return NextResponse.json({
    id: result.transaction_id ?? null,
    reference: result.reference ?? null,
    amount: result.amount ?? parsed.data.amount,
    status: result.status ?? "accepted_sandbox",
    created_at: null,
    sandbox: true,
    delivered: false,
    operator: parsed.data.operator,
    offer_code: result.offer_code ?? offerCode,
    notice: "Simulation enregistrée (ledger/wallet suivis). Aucune recharge réelle effectuée auprès de Digicel ou Natcom.",
  });
}
