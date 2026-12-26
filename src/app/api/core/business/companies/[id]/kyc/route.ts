import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createClient } from "@/lib/supabase/server";
import { assertSameOrigin } from "@/lib/core/security";

const schema = z.object({
  documentType: z.enum(["registration_certificate", "tax_id", "trade_license", "other"]),
  documentNumber: z.string().min(4).max(100),
  beneficialOwnerName: z.string().min(3).max(200),
  beneficialOwnerId: z.string().max(100).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const originErr = assertSameOrigin(request);
  if (originErr) return originErr;
  const auth = await getAuthContext();
  if (!auth) return unauthorized();
  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("core_submit_company_kyc", {
    p_company_id: id,
    p_document_type: parsed.data.documentType,
    p_document_number: parsed.data.documentNumber,
    p_beneficial_owner_name: parsed.data.beneficialOwnerName,
    p_beneficial_owner_id: parsed.data.beneficialOwnerId ?? null,
    p_notes: parsed.data.notes ?? null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
