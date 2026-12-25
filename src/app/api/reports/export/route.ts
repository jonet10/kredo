import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthContext, hasPermission, forbidden, unauthorized } from "@/lib/server/auth";
import { demoLedger } from "@/lib/data/demo";

function csvCell(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    const header = "date,journal,account,debit_htg,credit_htg,memo";
    const rows = demoLedger.map((e) => `${e.date},${csvCell(e.journal)},${csvCell(e.account)},${e.debit},${e.credit},${csvCell(e.memo)}`);
    return new NextResponse([header, ...rows].join("\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="kredo-ledger-demo.csv"' },
    });
  }

  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "ledger.read")) return forbidden("ledger.read");

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ledger_entries")
    .select("created_at, journal_id, debit, credit, memo, ledger_accounts(code, name)")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const header = "created_at,journal_id,account_code,account_name,debit_htg,credit_htg,memo";
  const rows = (data ?? []).map((e) => {
    const account = Array.isArray(e.ledger_accounts) ? e.ledger_accounts[0] : e.ledger_accounts;
    return [
      csvCell(e.created_at),
      csvCell(e.journal_id),
      csvCell(account && typeof account === "object" && "code" in account ? account.code : ""),
      csvCell(account && typeof account === "object" && "name" in account ? account.name : ""),
      e.debit,
      e.credit,
      csvCell(e.memo),
    ].join(",");
  });
  return new NextResponse([header, ...rows].join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="kredo-ledger.csv"' },
  });
}
