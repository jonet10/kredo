import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "audit.read")) return forbidden("audit.read");
  const admin = createAdminClient();
  const limit = Math.min(Number(request.nextUrl.searchParams.get("limit") ?? 100), 200);
  const { data, error } = await admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ logs: data ?? [] });
}
