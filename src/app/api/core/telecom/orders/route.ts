import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { assertSameOrigin, coreRateLimit } from "@/lib/core/security";

const schema = z.object({
  phone: z.string().regex(/^\+509\s?[0-9]{8}$/, "Numéro haïtien +509 attendu"),
  operator: z.enum(["digicel", "natcom"]),
  offerCode: z.string().min(3),
  idempotencyKey: z.string().min(8).max(128),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();
  const { data, error } = await admin.from("telecom_transactions").select("*").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ orders: data ?? [] });
}

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const rate = await coreRateLimit(request, "telecom", 8, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("core_telecom_order", {
    p_offer_code: parsed.data.offerCode,
    p_phone: parsed.data.phone,
    p_operator: parsed.data.operator,
    p_idempotency_key: parsed.data.idempotencyKey,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ...(data as object), sandbox: true, delivered: false });
}
