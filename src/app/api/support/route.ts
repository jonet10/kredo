import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { assertSameOrigin, coreRateLimit } from "@/lib/core/security";

const schema = z.object({
  subject: z.string().min(3).max(200),
  message: z.string().min(5).max(2000),
});

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const rate = await coreRateLimit(request, "support", 5, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée" }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("support_tickets")
    .insert({ user_id: ctx.userId, subject: parsed.data.subject, message: parsed.data.message, status: "open" })
    .select("id, subject, status, created_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ticket: data });
}
