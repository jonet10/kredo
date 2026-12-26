import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertSameOrigin, coreRateLimit } from "@/lib/core/security";

const schema = z.object({
  entityType: z.enum(["loan", "telecom_transaction", "wallet_transaction", "credit_application", "company"]),
  entityId: z.string().uuid(),
  reason: z.string().min(10).max(1000),
  companyId: z.string().uuid().optional().nullable(),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();
  const { data, error } = await admin.from("disputes").select("*").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ disputes: data ?? [] });
}

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const rate = await coreRateLimit(request, "dispute", 5, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("core_open_dispute", {
    p_entity_type: parsed.data.entityType,
    p_entity_id: parsed.data.entityId,
    p_company_id: parsed.data.companyId ?? null,
    p_reason: parsed.data.reason,
    p_evidence: {},
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
