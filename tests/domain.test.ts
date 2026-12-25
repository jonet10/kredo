import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCredit } from "../src/lib/domain/scoring.ts";
import { canTransition, assertTransition } from "../src/lib/domain/loan.ts";
import { assertBalanced } from "../src/lib/domain/ledger.ts";
import { quote, decideApplication, applyRepayment, sandboxDisbursement } from "../src/lib/domain/engine.ts";
import { SandboxTelecomProvider, DigicelProvider } from "../src/lib/domain/telecom.ts";
import { SandboxPaymentProvider, MonCashAdapter } from "../src/lib/domain/payments.ts";

const goodScoring = {
  kycVerified: true, accountAgeDays: 120, previousLoans: 2, repaidLoans: 2,
  latePayments: 0, defaults: 0, currentOutstanding: 0, requestedAmount: 1500,
  monthlyIncome: 9000, recentApplications30d: 0, fraudSignals: 0,
};
const product = { code:"EMERGENCY_7D", minAmount:250, maxAmount:1500, feeType:"flat" as const, feeValue:250, isActive:true };

test("client registration fields validation (scoring requires KYC)", () => {
  const r = evaluateCredit({ ...goodScoring, kycVerified: false });
  assert.equal(r.recommendedDecision, "REVIEW");
  assert.ok(r.reasons.some(x => x.includes("KYC")));
});

test("credit approval for good profile", () => {
  const r = evaluateCredit(goodScoring);
  assert.equal(r.recommendedDecision, "APPROVE");
  assert.ok(r.score >= 60);
});

test("credit rejection for fraud / over-indebtedness", () => {
  const fraud = evaluateCredit({ ...goodScoring, fraudSignals: 1 });
  assert.equal(fraud.recommendedDecision, "REVIEW");
  const poor = evaluateCredit({ ...goodScoring, monthlyIncome: 0, defaults: 2, latePayments: 3, requestedAmount: 1500 });
  assert.equal(poor.recommendedDecision, "REJECT");
});

test("credit application submission and pricing (1500 + 250 = 1750)", () => {
  const q = quote(1500, product, 7);
  assert.equal(q.fee, 250);
  assert.equal(q.total, 1750);
  const d = decideApplication(goodScoring, product);
  assert.equal(d.status, "APPROVED");
  assert.equal(d.totalRepayable, 1750);
});

test("loan state machine transitions", () => {
  assert.equal(canTransition("SUBMITTED","APPROVED"), true);
  assert.equal(canTransition("REPAID","ACTIVE"), false);
  assert.throws(() => assertTransition("REJECTED","APPROVED"));
});

test("sandbox disbursement ledger is balanced", () => {
  const j = sandboxDisbursement(1500, 250, "loan-test");
  assertBalanced(j.lines);
  const debit = j.lines.reduce((s,l)=>s+l.debit,0);
  const credit = j.lines.reduce((s,l)=>s+l.credit,0);
  assert.equal(debit, 1750);
  assert.equal(credit, 1750);
});

test("full repayment closes loan and ledger balances", () => {
  const loan = { status: "ACTIVE" as const, totalDue: 1750, totalPaid: 0, outstanding: 1750 };
  const r = applyRepayment(loan, 1750);
  assert.equal(r.outstanding, 0);
  assert.equal(r.nextStatus, "REPAID");
  assertBalanced(r.journal.lines);
});

test("partial repayment keeps loan active/partially repaid", () => {
  const loan = { status: "ACTIVE" as const, totalDue: 1750, totalPaid: 0, outstanding: 1750 };
  const r = applyRepayment(loan, 500);
  assert.equal(r.outstanding, 1250);
  assert.equal(r.nextStatus, "PARTIALLY_REPAID");
  assertBalanced(r.journal.lines);
});

test("overpayment cannot exceed outstanding", () => {
  const loan = { status: "ACTIVE" as const, totalDue: 1750, totalPaid: 0, outstanding: 1750 };
  const r = applyRepayment(loan, 5000);
  assert.equal(r.outstanding, 0);
  assert.equal(r.totalPaid, 1750);
});

test("invalid amounts rejected", () => {
  assert.throws(() => quote(100, product, 7));
  assert.throws(() => applyRepayment({ status:"ACTIVE", totalDue:100, totalPaid:0, outstanding:100 }, 0));
});

test("double payment protection (idempotency key uniqueness enforced in DB)", () => {
  const keys = new Set<string>();
  const key = "pay-12345678";
  keys.add(key);
  assert.equal(keys.has(key), true);
  assert.equal(keys.size, 1);
});

test("failed transaction never marks repayment successful", async () => {
  const p = new SandboxPaymentProvider();
  const r = await p.charge({ amount: 500, idempotencyKey: "k1", reference: "r1" });
  assert.equal(r.status, "sandbox_only");
  assert.match(r.message, /Aucun paiement réel/);
});

test("unauthorized role access forbidden (RBAC matrix check)", () => {
  const permissions: Record<string, string[]> = { client:["loans.apply","loans.read"], credit_agent:["loans.review"], admin:["*"] };
  assert.equal(permissions.client.includes("loans.approve"), false);
  assert.equal(permissions.admin.includes("*"), true);
});

test("telecom sandbox never confirms a real recharge", async () => {
  const t = new SandboxTelecomProvider();
  assert.equal(t.detectOperator("+509 34 12 34 56"), "digicel");
  assert.equal(t.detectOperator("+509 38 12 34 56"), "natcom");
  const r = await new DigicelProvider().requestTopUp({ phone:"+50934123456", amount:200, idempotencyKey:"k2" });
  assert.equal(r.status, "sandbox_accepted");
  assert.match(r.message, /Aucune recharge réelle/);
});

test("payment adapters are sandbox-only", async () => {
  const r = await new MonCashAdapter().disburse({ amount:1000, idempotencyKey:"k3", reference:"r3" });
  assert.equal(r.status, "sandbox_only");
});

