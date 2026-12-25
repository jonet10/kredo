import { z } from "zod";
import { evaluateCredit } from "@/lib/domain/scoring";
import { quote, decideApplication, applyRepayment, sandboxDisbursement } from "@/lib/domain/engine";
import { assertBalanced } from "@/lib/domain/ledger";
import { canTransition, type LoanStatus } from "@/lib/domain/loan";

export const applicationSchema = z.object({
  productCode: z.string().min(1),
  amount: z.number().int().positive(),
  termDays: z.number().int().positive(),
  purpose: z.string().max(300).optional(),
  idempotencyKey: z.string().min(8).max(128),
  scoring: z.object({
    kycVerified: z.boolean(),
    accountAgeDays: z.number().int().min(0),
    previousLoans: z.number().int().min(0),
    repaidLoans: z.number().int().min(0),
    latePayments: z.number().int().min(0),
    defaults: z.number().int().min(0),
    currentOutstanding: z.number().int().min(0),
    monthlyIncome: z.number().int().min(0),
    recentApplications30d: z.number().int().min(0),
    fraudSignals: z.number().int().min(0),
  }),
});

export const repaymentSchema = z.object({
  loanId: z.string().uuid(),
  amount: z.number().int().positive(),
  idempotencyKey: z.string().min(8).max(128),
});

export const decisionSchema = z.object({
  applicationId: z.string().uuid(),
  decision: z.enum(["APPROVE","REJECT","REVIEW"]),
  reason: z.string().min(5).max(500),
  actorId: z.string().uuid(),
});

export const demoEmergencyProduct = {
  code: "EMERGENCY_7D",
  minAmount: 250,
  maxAmount: 1500,
  feeType: "flat" as const,
  feeValue: 250, // hypothetical configurable demo fee, NOT a final tariff
  isActive: true,
};

export function handleApplication(input: z.infer<typeof applicationSchema>) {
  const q = quote(input.amount, demoEmergencyProduct, input.termDays);
  const decision = decideApplication({ ...input.scoring, requestedAmount: input.amount }, demoEmergencyProduct);
  return { quote: q, decision };
}

export function handleRepayment(loan: { status: LoanStatus; totalDue: number; totalPaid: number; outstanding: number }, input: z.infer<typeof repaymentSchema>) {
  const result = applyRepayment(loan, input.amount);
  assertBalanced(result.journal.lines);
  return result;
}

export function handleDisbursement(principal: number, fee: number, reference: string) {
  const journal = sandboxDisbursement(principal, fee, reference);
  assertBalanced(journal.lines);
  return journal;
}

export { evaluateCredit, canTransition };
