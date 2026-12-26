import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();
  const walletId = request.nextUrl.searchParams.get("walletId");
  let query = admin.from("wallet_transactions").select("id,created_at,type,direction,amount,fee_amount,balance_after,reference,description,scope").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(200);
  if (walletId) query = query.eq("wallet_id", walletId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const rows = data ?? [];

  const accept = request.headers.get("accept") ?? "";
  const format = request.nextUrl.searchParams.get("format");
  if (format === "csv" || accept.includes("text/csv")) {
    const header = "id,created_at,type,direction,amount,fee_amount,balance_after,reference,description,scope";
    const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const body = [header, ...rows.map((r) => [r.id, r.created_at, r.type, r.direction, r.amount, r.fee_amount, r.balance_after, r.reference, r.description, r.scope].map(escape).join(","))].join("\n");
    return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=wallet-statement.csv" } });
  }
  return NextResponse.json({ transactions: rows });
}
