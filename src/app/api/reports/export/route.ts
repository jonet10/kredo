import { NextResponse } from "next/server";
import { demoLedger } from "@/lib/data/demo";

export async function GET() {
  const header = "date,journal,account,debit_htg,credit_htg,memo";
  const rows = demoLedger.map(e => `${e.date},${e.journal},"${e.account}",${e.debit},${e.credit},"${e.memo}"`);
  const csv = [header, ...rows].join("\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="kredo-ledger-demo.csv"',
    },
  });
}
