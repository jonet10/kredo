import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { assertSameOrigin } from "@/lib/core/security";

const schema = z.object({
  disputeId: z.string().uuid(),
  decision: z.enum(["RESOLVE", "REJECT"]),
  resolution: z.string().min(5).max(2000),
});

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "disputes.review")) return forbidden("disputes.review");
  const admin = createAdminClient();
  const { data, error } = await admin.from("disputes").select("*, profile:profiles(full_name,email)").order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ disputes: data ?? [] });
}

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "disputes.review")) return forbidden("disputes.review");
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("core_resolve_dispute", {
    p_dispute_id: parsed.data.disputeId,
    p_decision: parsed.data.decision,
    p_resolution: parsed.data.resolution,
    p_adjust_journal_id: null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
