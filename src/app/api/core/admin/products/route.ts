import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertSameOrigin } from "@/lib/core/security";

const createSchema = z.object({
  code: z.string().min(3).max(64).regex(/^[A-Z0-9_]+$/, "Code: majuscules/chiffres/_"),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional().nullable(),
  category: z.string().min(2).max(60).default("personal"),
  product_type: z.string().min(2).max(60).default("emergency"),
  min_amount: z.number().int().min(0),
  max_amount: z.number().int().min(1),
  min_term_days: z.number().int().min(1).default(7),
  max_term_days: z.number().int().min(1).default(30),
  fee_type: z.enum(["flat", "percent"]).default("flat"),
  fee_value: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "products.read") && !hasPermission(ctx, "products.manage")) return forbidden("products.read");
  const admin = createAdminClient();
  const { data, error } = await admin.from("credit_products").select("*").order("category").order("code");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ products: data ?? [] });
}

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "products.manage")) return forbidden("products.manage");
  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.max_amount < parsed.data.min_amount) return NextResponse.json({ error: "max_amount doit être >= min_amount" }, { status: 400 });
  const admin = createAdminClient();
  const { data, error } = await admin.from("credit_products").insert(parsed.data).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ product: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "products.manage")) return forbidden("products.manage");
  const body = await request.json().catch(() => null) as { id?: string; is_active?: boolean; fee_value?: number; name?: string; max_amount?: number; min_amount?: number } | null;
  if (!body?.id) return NextResponse.json({ error: "id requis" }, { status: 400 });
  const admin = createAdminClient();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (typeof body.fee_value === "number") patch.fee_value = body.fee_value;
  if (typeof body.name === "string") patch.name = body.name;
  if (typeof body.max_amount === "number") patch.max_amount = body.max_amount;
  if (typeof body.min_amount === "number") patch.min_amount = body.min_amount;
  const { data, error } = await admin.from("credit_products").update(patch).eq("id", body.id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ product: data });
}
