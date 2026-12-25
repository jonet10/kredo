import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";

const schema = z.object({
  loanId: z.string().uuid(),
  accepted: z.literal(true),
});

export async function POST(request: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Acceptation explicite requise." }, { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_accept_loan", {
    p_loan_id: parsed.data.loanId,
    p_accepted: true,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ...data, sandbox: true });
}
