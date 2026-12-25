export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface ScoringInput {
  kycVerified: boolean;
  accountAgeDays: number;
  previousLoans: number;
  repaidLoans: number;
  latePayments: number;
  defaults: number;
  currentOutstanding: number;
  requestedAmount: number;
  monthlyIncome: number;
  recentApplications30d: number;
  fraudSignals: number;
}

export interface ScoringResult {
  score: number;
  level: number;
  riskLevel: RiskLevel;
  recommendedDecision: "APPROVE" | "REVIEW" | "REJECT";
  maxAmount: number;
  reasons: string[];
  factors: Record<string, number>;
}

const LEVEL_LIMITS: Record<number, number> = { 1: 500, 2: 1000, 3: 1500, 4: 3000, 5: 5000 };

export function evaluateCredit(input: ScoringInput): ScoringResult {
  const reasons: string[] = [];
  const factors: Record<string, number> = {};
  factors.identity = input.kycVerified ? 20 : 0;
  if (!input.kycVerified) reasons.push("Identité non vérifiée (KYC requis).");
  factors.accountAge = Math.min(10, Math.floor(input.accountAgeDays / 30) * 2);
  if (input.accountAgeDays < 7) reasons.push("Compte trop récent.");
  const repaymentRatio = input.previousLoans > 0 ? input.repaidLoans / input.previousLoans : 0.5;
  factors.repaymentHistory = Math.max(0, Math.min(25, Math.round(repaymentRatio * 25) - Math.min(15, input.latePayments * 3) - Math.min(25, input.defaults * 10)));
  if (input.latePayments > 0) reasons.push(`${input.latePayments} retard(s) de paiement constaté(s).`);
  if (input.defaults > 0) reasons.push(`Défaut(s) de paiement: ${input.defaults}.`);
  const disposable = Math.max(0, input.monthlyIncome - input.currentOutstanding);
  const affordabilityRatio = input.requestedAmount > 0 ? disposable / input.requestedAmount : 1;
  factors.affordability = affordabilityRatio >= 3 ? 20 : affordabilityRatio >= 2 ? 15 : affordabilityRatio >= 1 ? 8 : 0;
  if (affordabilityRatio < 1) reasons.push("Capacité de remboursement insuffisante.");
  factors.exposure = input.currentOutstanding === 0 ? 10 : input.currentOutstanding <= 1000 ? 7 : input.currentOutstanding <= 3000 ? 4 : 1;
  if (input.currentOutstanding > 3000) reasons.push("Encours actuel élevé.");
  factors.behavior = Math.max(0, 10 - input.recentApplications30d * 2);
  if (input.recentApplications30d > 3) reasons.push("Trop de demandes récentes (30 jours).");
  factors.fraud = input.fraudSignals > 0 ? -25 : 5;
  if (input.fraudSignals > 0) reasons.push("Signal(s) de fraude détecté(s) — révision requise.");
  let score = Math.round(factors.identity + factors.accountAge + factors.repaymentHistory + factors.affordability + factors.exposure + factors.behavior + factors.fraud);
  score = Math.max(0, Math.min(100, score));
  const level = score >= 85 ? 5 : score >= 70 ? 4 : score >= 55 ? 3 : score >= 40 ? 2 : 1;
  const maxAmount = LEVEL_LIMITS[level];
  const riskLevel: RiskLevel = score >= 75 ? "low" : score >= 50 ? "medium" : score >= 30 ? "high" : "critical";
  let recommendedDecision: "APPROVE" | "REVIEW" | "REJECT" = "REVIEW";
  if (input.fraudSignals > 0 || !input.kycVerified) recommendedDecision = "REVIEW";
  else if (score >= 60 && input.requestedAmount <= maxAmount && affordabilityRatio >= 1) recommendedDecision = "APPROVE";
  else if (score < 35 || affordabilityRatio < 0.8) recommendedDecision = "REJECT";
  if (input.requestedAmount > maxAmount) {
    reasons.push(`Montant demandé (${input.requestedAmount} HTG) dépasse la limite du niveau (${maxAmount} HTG).`);
    if (recommendedDecision === "APPROVE") recommendedDecision = "REVIEW";
  }
  if (reasons.length === 0) reasons.push("Profil cohérent avec les règles de crédit configurées.");
  return { score, level, riskLevel, recommendedDecision, maxAmount, reasons, factors };
}

export function levelLimit(level: number): number {
  return LEVEL_LIMITS[Math.max(1, Math.min(5, level))] ?? 500;
}
