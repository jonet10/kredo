import { NextResponse, type NextRequest } from "next/server";
import { repaymentSchema } from "@/lib/domain/service";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = repaymentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validation échouée" }, { status: 400 });
  // In production: load loan from DB, check ownership & RBAC, check idempotency_key,
  // require confirmed provider/ reconciliation before status success.
  return NextResponse.json({ error: "Remboursement réel désactivé en mode démonstration/sandbox." }, { status: 403 });
}
