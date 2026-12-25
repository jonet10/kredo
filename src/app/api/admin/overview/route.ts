import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthContext, hasPermission, forbidden, unauthorized } from "@/lib/server/auth";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "reports.read")) return forbidden("reports.read");
  const admin = createAdminClient();

  const [profiles, applications, loans, journals, entries, audit, risk] = await Promise.all([
    admin.from("profiles").select("id, status"),
    admin.from("credit_applications").select("id, user_id, amount, total_repayable, status, created_at, decision_reason, profiles!credit_applications_user_id_fkey(full_name, email), credit_products(name)"),
    admin.from("loans").select("id, user_id, status, principal_amount, total_due, total_paid, outstanding_amount, credit_products(name)"),
    admin.from("ledger_journals").select("id, description, created_at, idempotency_key").order("created_at", { ascending: false }).limit(30),
    admin.from("ledger_entries")
      .select("id, journal_id, debit, credit, memo, created_at, ledger_accounts(code, name)")
      .order("created_at", { ascending: false })
      .limit(100),
    admin.from("audit_logs").select("id, action, entity_type, entity_id, created_at, actor_id").order("created_at", { ascending: false }).limit(30),
    admin.from("risk_events").select("id, event_type, severity, message, created_at").order("created_at", { ascending: false }).limit(30),
  ]);

  const debit = (entries.data ?? []).reduce((s, e) => s + (e.debit ?? 0), 0);
  const credit = (entries.data ?? []).reduce((s, e) => s + (e.credit ?? 0), 0);
  return NextResponse.json({
    stats: {
      totalClients: profiles.data?.length ?? 0,
      activeClients: profiles.data?.filter((p) => p.status === "active").length ?? 0,
      pendingApplications: applications.data?.filter((a) => a.status === "submitted" || a.status === "under_review").length ?? 0,
      activeLoans: loans.data?.filter((l) => ["ACTIVE", "PARTIALLY_REPAID", "OVERDUE", "DISBURSED"].includes(l.status)).length ?? 0,
      totalDisbursed: loans.data?.reduce((s, l) => s + (l.principal_amount ?? 0), 0) ?? 0,
      totalRepaid: loans.data?.reduce((s, l) => s + (l.total_paid ?? 0), 0) ?? 0,
      ledgerDebit: debit,
      ledgerCredit: credit,
      realFundsAvailable: 0,
    },
    applications: applications.data ?? [],
    loans: loans.data ?? [],
    journals: journals.data ?? [],
    ledgerEntries: entries.data ?? [],
    auditLogs: audit.data ?? [],
    riskEvents: risk.data ?? [],
    sandbox: true,
  });
}
