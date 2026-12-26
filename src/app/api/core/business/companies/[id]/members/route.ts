import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createClient } from "@/lib/supabase/server";
import { assertSameOrigin } from "@/lib/core/security";

const schema = z.object({
  memberUserId: z.string().uuid(),
  role: z.enum(["owner", "manager", "accountant", "authorized_employee"]),
  active: z.boolean().default(true),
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
  const { data, error } = await supabase.rpc("core_manage_company_member", {
    p_company_id: id,
    p_member_user_id: parsed.data.memberUserId,
    p_role: parsed.data.role,
    p_active: parsed.data.active,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
