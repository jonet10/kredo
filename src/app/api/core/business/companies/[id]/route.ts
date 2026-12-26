import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await getAuthContext();
  if (!auth) return unauthorized();
  const { id } = await ctx.params;
  const admin = createAdminClient();

  const [company, members, kyc, financials, establishments] = await Promise.all([
    admin.from("companies").select("*").eq("id", id).maybeSingle(),
    admin.from("company_members").select("id,user_id,role,is_active,created_at").eq("company_id", id).order("created_at", { ascending: true }),
    admin.from("company_kyc").select("*").eq("company_id", id).order("created_at", { ascending: false }).limit(10),
    admin.from("company_financials").select("*").eq("company_id", id).order("fiscal_year", { ascending: false }).limit(5),
    admin.from("company_establishments").select("*").eq("company_id", id).order("created_at", { ascending: true }),
  ]);

  if (!company.data) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 404 });
  const isMember = (members.data ?? []).some((m) => (m as { user_id: string }).user_id === auth.userId);
  const isStaff = auth.roles.some((r) => ["admin", "credit_agent", "finance_manager", "support_agent"].includes(r));
  if (!isMember && !isStaff) return NextResponse.json({ error: "Accès interdit." }, { status: 403 });

  return NextResponse.json({
    company: company.data,
    members: members.data ?? [],
    kyc: kyc.data ?? [],
    financials: financials.data ?? [],
    establishments: establishments.data ?? [],
  });
}
