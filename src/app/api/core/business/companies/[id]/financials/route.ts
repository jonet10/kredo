import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createClient } from "@/lib/supabase/server";
import { assertSameOrigin } from "@/lib/core/security";

const schema = z.object({
  monthlyRevenue: z.number().int().min(0),
  monthlyExpenses: z.number().int().min(0),
  inventoryValue: z.number().int().min(0).default(0),
  employeesCount: z.number().int().min(0).default(0),
  declaredCapacity: z.number().int().min(0).default(0),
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
  const { data, error } = await supabase.rpc("core_upsert_company_financials", {
    p_company_id: id,
    p_monthly_revenue: parsed.data.monthlyRevenue,
    p_monthly_expenses: parsed.data.monthlyExpenses,
    p_inventory_value: parsed.data.inventoryValue,
    p_employees_count: parsed.data.employeesCount,
    p_declared_capacity: parsed.data.declaredCapacity,
    p_notes: parsed.data.notes ?? null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
