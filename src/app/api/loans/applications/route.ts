import { NextResponse, type NextRequest } from "next/server";
import { applicationSchema, handleApplication } from "@/lib/domain/service";

// No secrets in frontend. Financial decisions MUST run server-side.
// In production, authenticate via Supabase JWT, verify RBAC, persist via service role,
// and enforce idempotency in PostgreSQL (unique idempotency_key).
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = applicationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }
  const result = handleApplication(parsed.data);
  return NextResponse.json({ ...result, sandbox: true, notice: "Simulation uniquement. Aucune décision financière réelle." });
}
