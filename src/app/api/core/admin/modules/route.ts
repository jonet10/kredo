import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertSameOrigin } from "@/lib/core/security";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "modules.manage") && !ctx.roles.includes("admin")) return forbidden("modules.manage");
  const admin = createAdminClient();
  const { data, error } = await admin.from("core_modules").select("*").order("code");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ modules: data ?? [] });
}

export async function PATCH(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "modules.manage") && !ctx.roles.includes("admin")) return forbidden("modules.manage");
  const body = await request.json().catch(() => null) as { code?: string; status?: string } | null;
  if (!body?.code || !body?.status) return NextResponse.json({ error: "code et status requis" }, { status: 400 });
  const admin = createAdminClient();
  const { data, error } = await admin.from("core_modules").update({ status: body.status, updated_at: new Date().toISOString() }).eq("code", body.code).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ module: data });
}
