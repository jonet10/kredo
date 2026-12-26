import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createClient } from "@/lib/supabase/server";
import { assertSameOrigin, coreRateLimit } from "@/lib/core/security";

const schema = z.object({
  action: z.enum(["enroll", "challenge", "verify"]),
  factorId: z.string().optional(),
  code: z.string().optional(),
  friendlyName: z.string().max(64).optional(),
});

/**
 * MFA TOTP (Supabase Auth). Activable par system_settings.require_admin_mfa.
 * No secrets stored outside Supabase Auth.
 */
export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const rate = await coreRateLimit(request, "mfa", 10, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });

  const supabase = await createClient();

  if (parsed.data.action === "enroll") {
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: parsed.data.friendlyName ?? "KREDO Admin" });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ factor: data });
  }

  if (parsed.data.action === "challenge") {
    if (!parsed.data.factorId) return NextResponse.json({ error: "factorId requis" }, { status: 400 });
    const { data, error } = await supabase.auth.mfa.challenge({ factorId: parsed.data.factorId });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ challenge: data });
  }

  if (!parsed.data.factorId || !parsed.data.code) {
    return NextResponse.json({ error: "factorId et code requis" }, { status: 400 });
  }
  const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId: parsed.data.factorId });
  if (cErr || !challenge) return NextResponse.json({ error: cErr?.message ?? "Challenge MFA impossible" }, { status: 400 });
  const { data, error } = await supabase.auth.mfa.verify({ factorId: parsed.data.factorId, challengeId: challenge.id, code: parsed.data.code });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ verified: data });
}
