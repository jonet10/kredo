import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertSameOrigin } from "@/lib/core/security";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "products.read") && !hasPermission(ctx, "products.manage")) return forbidden("products.read");
  const admin = createAdminClient();
  const { data, error } = await admin.from("credit_products").select("*").order("category").order("code");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ products: data ?? [] });
}

export async function PATCH(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "products.manage")) return forbidden("products.manage");
  const body = await request.json().catch(() => null) as { id?: string; is_active?: boolean; fee_value?: number } | null;
  if (!body?.id) return NextResponse.json({ error: "id requis" }, { status: 400 });
  const admin = createAdminClient();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (typeof body.fee_value === "number") patch.fee_value = body.fee_value;
  const { data, error } = await admin.from("credit_products").update(patch).eq("id", body.id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ product: data });
}
