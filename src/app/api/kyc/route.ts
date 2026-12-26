import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, unauthorized, isStaff } from "@/lib/server/auth";
import { assertSameOrigin, coreRateLimit } from "@/lib/core/security";

const kycSchema = z.object({
  documentType: z.enum(["national_id", "passport", "birth_certificate"]),
  documentNumber: z.string().min(4).max(64),
  notes: z.string().max(500).optional(),
});

export async function POST(request: NextRequest) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const rate = await coreRateLimit(request, "kyc", 5, 60_000);
  if (rate) return rate;
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = kycSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("identity_verifications")
    .insert({
      user_id: ctx.userId,
      status: "submitted",
      document_type: parsed.data.documentType,
      document_number: parsed.data.documentNumber,
      submitted_at: new Date().toISOString(),
      metadata: { notes: parsed.data.notes ?? "", sandbox: true },
    })
    .select("id, status, document_type, submitted_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ verification: data, notice: "Dossier KYC soumis pour révision humaine. Aucune vérification externe automatique." });
}

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const supabase = await createClient();
  let query = supabase
    .from("identity_verifications")
    .select("id, user_id, status, document_type, submitted_at, reviewed_at, rejection_reason")
    .order("created_at", { ascending: false })
    .limit(50);
  if (!isStaff(ctx)) query = query.eq("user_id", ctx.userId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ verifications: data ?? [] });
}
