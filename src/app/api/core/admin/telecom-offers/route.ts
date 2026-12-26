import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertSameOrigin } from "@/lib/core/security";

const schema = z.object({
  provider_code: z.enum(["digicel", "natcom", "sandbox_telco"]),
  code: z.string().min(3).max(64),
  name: z.string().min(2).max(120),
  product_type: z.enum(["airtime", "data_bundle"]),
  amount: z.number().int().min(1),
  fee_amount: z.number().int().min(0).default(0),
  active: z.boolean().default(true),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "telecom.read") && !hasPermission(ctx, "products.manage")) return forbidden("telecom.read");
  const admin = createAdminClient();
  const { data, error } = await admin.from("telecom_offers").select("*, provider:telecom_providers(id,code,name)").order("amount");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ offers: data ?? [] });
}

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "products.manage")) return forbidden("products.manage");
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  const admin = createAdminClient();
  const { data: provider } = await admin.from("telecom_providers").select("id").eq("code", parsed.data.provider_code).maybeSingle();
  if (!provider) return NextResponse.json({ error: "Fournisseur introuvable" }, { status: 400 });
  const { data, error } = await admin.from("telecom_offers").insert({
    provider_id: (provider as { id: string }).id,
    code: parsed.data.code,
    name: parsed.data.name,
    product_type: parsed.data.product_type,
    amount: parsed.data.amount,
    fee_amount: parsed.data.fee_amount,
    active: parsed.data.active,
  }).select("*, provider:telecom_providers(code,name)").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ offer: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "products.manage")) return forbidden("products.manage");
  const body = await request.json().catch(() => null) as { id?: string; active?: boolean; fee_amount?: number; amount?: number; name?: string } | null;
  if (!body?.id) return NextResponse.json({ error: "id requis" }, { status: 400 });
  const admin = createAdminClient();
  const patch: Record<string, unknown> = {};
  if (typeof body.active === "boolean") patch.active = body.active;
  if (typeof body.fee_amount === "number") patch.fee_amount = body.fee_amount;
  if (typeof body.amount === "number") patch.amount = body.amount;
  if (typeof body.name === "string") patch.name = body.name;
  const { data, error } = await admin.from("telecom_offers").update(patch).eq("id", body.id).select("*, provider:telecom_providers(code,name)").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ offer: data });
}
