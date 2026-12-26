import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertSameOrigin } from "@/lib/core/security";

const schema = z.object({
  code: z.string().min(3).max(64),
  module: z.string().min(2).max(40),
  operation: z.string().min(2).max(40),
  fee_type: z.enum(["flat", "percent"]).default("flat"),
  fee_value: z.number().int().min(0),
  min_fee: z.number().int().min(0).default(0),
  max_fee: z.number().int().min(0).default(0),
  active: z.boolean().default(true),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "fees.manage") && !hasPermission(ctx, "products.read")) return forbidden("fees.manage");
  const admin = createAdminClient();
  const { data, error } = await admin.from("fee_rules").select("*").order("module").order("code");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ feeRules: data ?? [] });
}

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "fees.manage")) return forbidden("fees.manage");
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  const admin = createAdminClient();
  const { data, error } = await admin.from("fee_rules").insert(parsed.data).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ feeRule: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "fees.manage")) return forbidden("fees.manage");
  const body = await request.json().catch(() => null) as { id?: string; active?: boolean; fee_value?: number; min_fee?: number; max_fee?: number } | null;
  if (!body?.id) return NextResponse.json({ error: "id requis" }, { status: 400 });
  const admin = createAdminClient();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.active === "boolean") patch.active = body.active;
  if (typeof body.fee_value === "number") patch.fee_value = body.fee_value;
  if (typeof body.min_fee === "number") patch.min_fee = body.min_fee;
  if (typeof body.max_fee === "number") patch.max_fee = body.max_fee;
  const { data, error } = await admin.from("fee_rules").update(patch).eq("id", body.id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ feeRule: data });
}
