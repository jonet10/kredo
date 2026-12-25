import { assertTransition, type LoanStatus } from "./loan.ts";
import { calcFlatFee, calcTotalDue } from "./money.ts";
import { repaymentJournal, disbursementJournal } from "./ledger.ts";
import { evaluateCredit, type ScoringInput } from "./scoring.ts";

export interface Product {
  code: string;
  minAmount: number;
  maxAmount: number;
  feeType: "flat" | "percent";
  feeValue: number;
  isActive: boolean;
}

export interface ApplicationRecord {
  id: string;
  amount: number;
  termDays: number;
  feeAmount: number;
  totalRepayable: number;
  status: "APPROVED" | "REJECTED" | "REVIEW";
  reasons: string[];
  score: number;
}

export function quote(principal: number, product: Product, termDays: number) {
  if (!product.isActive) throw new Error("Produit désactivé.");
  if (principal < product.minAmount || principal > product.maxAmount) {
    throw new Error(`Montant hors limites (${product.minAmount}–${product.maxAmount} HTG).`);
  }
  const fee = calcFlatFee(principal, product.feeType, product.feeValue);
  return { principal, fee, total: calcTotalDue(principal, fee), termDays };
}

export function decideApplication(input: ScoringInput, product: Product): ApplicationRecord {
  const scoring = evaluateCredit(input);
  const q = quote(input.requestedAmount, product, 7);
  const status = scoring.recommendedDecision === "APPROVE" ? "APPROVED"
    : scoring.recommendedDecision === "REJECT" ? "REJECTED" : "REVIEW";
  return {
    id: `app-${Date.now()}`,
    amount: q.principal,
    termDays: q.termDays,
    feeAmount: q.fee,
    totalRepayable: q.total,
    status,
    reasons: scoring.reasons,
    score: scoring.score,
  };
}

export function applyRepayment(
  loan: { status: LoanStatus; totalDue: number; totalPaid: number; outstanding: number },
  amount: number,
  penalty = 0
) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Montant invalide.");
  if (!["ACTIVE","PARTIALLY_REPAID","OVERDUE","DISBURSED"].includes(loan.status)) {
    throw new Error("Prêt non remboursable dans cet état.");
  }
  const applied = Math.min(amount, loan.outstanding);
  const totalPaid = loan.totalPaid + applied;
  const outstanding = loan.outstanding - applied;
  const nextStatus: LoanStatus = outstanding === 0 ? "REPAID" : "PARTIALLY_REPAID";
  assertTransition(loan.status, nextStatus);
  const journal = repaymentJournal(applied, 0, penalty, `loan-${Date.now()}`);
  return { totalPaid, outstanding, nextStatus, journal };
}

export function sandboxDisbursement(principal: number, fee: number, ref: string) {
  return disbursementJournal(principal, fee, ref);
}

