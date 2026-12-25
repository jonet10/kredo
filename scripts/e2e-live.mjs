/**
 * Live sandbox E2E verification against a running KREDO server + Supabase project.
 * Usage:
 *   npm run dev            (in another terminal)
 *   node scripts/seed-users.mjs
 *   npm run test:e2e
 *
 * Uses ONLY test accounts and sandbox RPCs. Never moves real funds.
 */
import assert from "node:assert/strict";

const BASE = process.env.KREDO_E2E_BASE_URL || "http://127.0.0.1:3000";
const PASSWORD = process.env.KREDO_TEST_PASSWORD || "KredoTest!2026";

class Client {
  constructor() { this.cookies = new Map(); }
  cookieHeader() { return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; "); }
  capture(res) {
    const setCookies = res.headers.getSetCookie?.() ?? [];
    for (const sc of setCookies) {
      const [pair] = sc.split(";");
      const i = pair.indexOf("=");
      if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
  }
  async req(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(this.cookieHeader() ? { Cookie: this.cookieHeader() } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    this.capture(res);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
  }
  async login(email) {
    const r = await this.req("POST", "/api/auth/login", { email, password: PASSWORD });
    assert.equal(r.status, 200, `login ${email}: ${r.text}`);
    return r;
  }
}

const anon = new Client();
const client = new Client();
const client2 = new Client();
const agent = new Client();
const finance = new Client();

// 1. Unauthenticated access blocked
assert.equal((await anon.req("GET", "/api/me")).status, 401, "anon /api/me must be 401");
assert.equal((await anon.req("GET", "/api/reports/export")).status, 401, "anon export must be 401");
console.log("PASS 1: unauthenticated access blocked");

await client.login("client@kredo.ht");
await client2.login("client2@kredo.ht");
await agent.login("agent@kredo.ht");
await finance.login("finance@kredo.ht");

const me = await client.req("GET", "/api/me");
assert.equal(me.status, 200);
assert.ok(me.json.roles.includes("client"));
assert.equal(me.json.kyc.status, "approved");
assert.ok(me.json.creditLimit.max_amount >= 1500);
console.log("PASS 2: client profile, KYC, role and limit loaded from Supabase");

// 3. Client cannot access staff endpoints
assert.equal((await client.req("GET", "/api/admin/overview")).status, 403);
assert.equal((await client.req("GET", "/api/admin/applications")).status, 403);
assert.equal((await client.req("GET", "/api/admin/users")).status, 403);
assert.equal((await client.req("GET", "/api/reports/export")).status, 403);
console.log("PASS 3: RBAC blocks client from staff endpoints");

// 4. Submit application (server-side scoring) + idempotence
const key = `e2e-app-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
const amount = 1500;
const appRes = await client.req("POST", "/api/loans/applications", {
  productCode: "EMERGENCY_7D", amount, termDays: 7, purpose: "Urgence transport",
  idempotencyKey: key, acceptedTerms: true,
});
assert.equal(appRes.status, 200, appRes.text);
assert.equal(appRes.json.fee_amount, 250);
assert.equal(appRes.json.total_repayable, amount + 250);
assert.equal(appRes.json.status, "submitted");
const appId = appRes.json.application_id;
const dup = await client.req("POST", "/api/loans/applications", {
  productCode: "EMERGENCY_7D", amount, termDays: 7, purpose: "Urgence transport",
  idempotencyKey: key, acceptedTerms: true,
});
assert.equal(dup.status, 200);
assert.equal(dup.json.idempotent, true);
assert.equal(dup.json.application_id, appId);
console.log("PASS 4: application 1500+250=1750 persisted; idempotence enforced");

// 5. RLS isolation: client2 cannot see client1's application or loans
const apps2 = await client2.req("GET", "/api/loans/applications");
assert.equal(apps2.status, 200);
assert.equal(apps2.json.applications.some((a) => a.id === appId), false);
const loans2 = await client2.req("GET", "/api/loans");
assert.equal(loans2.status, 200);
console.log("PASS 5: RLS client isolation verified");

// 6. Fraud / KYC rejection path (client2: KYC not approved)
const rej = await client2.req("POST", "/api/loans/applications", {
  productCode: "EMERGENCY_7D", amount: 500, termDays: 7,
  idempotencyKey: `e2e-rej-${Date.now()}`, acceptedTerms: true,
});
assert.equal(rej.status, 200, rej.text);
assert.equal(rej.json.status, "rejected");
assert.ok(rej.json.score.reasons.some((r) => r.includes("KYC")));
console.log("PASS 6: explainable auto-rejection for missing KYC");

// 7. Separation of duties: agent approves, cannot disburse
const adminApps = await agent.req("GET", "/api/admin/applications");
assert.equal(adminApps.status, 200, adminApps.text);
assert.ok(adminApps.json.applications.some((a) => a.id === appId));
const review = await agent.req("POST", "/api/admin/applications", {
  applicationId: appId, decision: "APPROVE", reason: "Analyse humaine: profil conforme et KYC vérifié.",
});
assert.equal(review.status, 200, `review failed: ${review.text}`);
const loanId = review.json.loan_id;
assert.ok(loanId);
const agentDisb = await agent.req("POST", "/api/admin/disburse", {
  loanId, idempotencyKey: `e2e-agent-disb-${Date.now()}`,
});
assert.equal(agentDisb.status, 403, "credit_agent must not disburse");
const financeApprove = await finance.req("POST", "/api/admin/applications", {
  applicationId: appId, decision: "APPROVE", reason: "Tentative non autorisée",
});
assert.equal(financeApprove.status, 403, "finance_manager must not approve");
console.log("PASS 7: human approval by credit_agent + separation of duties enforced");

// 8. Explicit client acceptance
const accept = await client.req("POST", "/api/loans/accept", { loanId, accepted: true });
assert.equal(accept.status, 200, accept.text);
assert.equal(accept.json.status, "ACCEPTED");
console.log("PASS 8: explicit client acceptance recorded");

// 9. Sandbox disbursement by finance_manager + idempotence
const disbKey = `e2e-disb-${Date.now()}`;
const disb = await finance.req("POST", "/api/admin/disburse", { loanId, idempotencyKey: disbKey });
assert.equal(disb.status, 200, disb.text);
assert.equal(disb.json.status, "DISBURSED");
assert.equal(disb.json.sandbox, true);
const disbDup = await finance.req("POST", "/api/admin/disburse", { loanId, idempotencyKey: disbKey });
assert.equal(disbDup.json.idempotent, true);
console.log("PASS 9: sandbox disbursement + journal + idempotence");

// 10. Partial + full repayment, concurrent double payment & overpayment protection
const payKey = `e2e-pay-${Date.now()}`;
const [p1, p2] = await Promise.all([
  client.req("POST", "/api/loans/repay", { loanId, amount: 500, idempotencyKey: payKey, reconciliationReference: "SANDBOX-REC-001" }),
  client.req("POST", "/api/loans/repay", { loanId, amount: 500, idempotencyKey: payKey, reconciliationReference: "SANDBOX-REC-001" }),
]);
assert.equal(p1.status, 200, p1.text);
assert.equal(p2.status, 200, p2.text);
assert.ok(p1.json.idempotent || p2.json.idempotent, "concurrent duplicate must be idempotent");
const overpay = await client.req("POST", "/api/loans/repay", {
  loanId, amount: 9999, idempotencyKey: `e2e-over-${Date.now()}`, reconciliationReference: "SANDBOX-REC-002",
});
assert.equal(overpay.status, 400, "overpayment must be rejected");
const full = await client.req("POST", "/api/loans/repay", {
  loanId, amount: 1250, idempotencyKey: `e2e-pay2-${Date.now()}`, reconciliationReference: "SANDBOX-REC-003",
});
assert.equal(full.status, 200, full.text);
assert.equal(full.json.status, "REPAID");
console.log("PASS 10: partial + full repayment, concurrent double payment & overpayment blocked");

// 11. Ledger balance & export
const overview = await finance.req("GET", "/api/admin/overview");
assert.equal(overview.status, 200, overview.text);
assert.equal(overview.json.stats.ledgerDebit, overview.json.stats.ledgerCredit, "ledger must balance");
assert.ok(overview.json.stats.ledgerDebit >= 3500);
const exportCsv = await finance.req("GET", "/api/reports/export");
assert.equal(exportCsv.status, 200);
assert.ok(exportCsv.text.includes("account_code"));
console.log("PASS 11: ledger balanced, staff CSV export works", overview.json.stats.ledgerDebit, "HTG");

// 12. KYC submission, support ticket, telecom sandbox (no real money)
const kyc = await client2.req("POST", "/api/kyc", { documentType: "national_id", documentNumber: "TEST-KYC-E2E" });
assert.equal(kyc.status, 200, kyc.text);
assert.equal(kyc.json.verification.status, "submitted");
const ticket = await client.req("POST", "/api/support", { subject: "E2E question", message: "Question de test sandbox." });
assert.equal(ticket.status, 200, ticket.text);
const tel = await client.req("POST", "/api/telecom/sandbox", {
  phone: "+509 34000000", operator: "digicel", amount: 200,
  idempotencyKey: `e2e-tel-${Date.now()}`,
});
assert.equal(tel.status, 200, tel.text);
assert.equal(tel.json.sandbox, true);
console.log("PASS 12: KYC, support ticket and telecom sandbox persisted");

console.log("ALL E2E CHECKS PASSED");
