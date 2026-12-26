import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertSameOrigin } from "@/lib/core/security";

const schema = z.object({
  userId: z.string().uuid(),
  level: z.number().int().min(1).max(10),
  maxAmount: z.number().int().min(0).max(500000),
  availableAmount: z.number().int().min(0).max(500000),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "limits.manage") && !hasPermission(ctx, "users.read")) return forbidden("limits.manage");
  const admin = createAdminClient();
  const { data, error } = await admin.from("credit_limits").select("*, profile:profiles(full_name,email)").order("updated_at", { ascending: false }).limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ limits: data ?? [] });
}

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "limits.manage")) return forbidden("limits.manage");
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  const admin = createAdminClient();
  const { data, error } = await admin.from("credit_limits").upsert({
    user_id: parsed.data.userId,
    level: parsed.data.level,
    max_amount: parsed.data.maxAmount,
    available_amount: parsed.data.availableAmount,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" }).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ limit: data });
}
