export const LOAN_STATUSES = [
  "DRAFT","SUBMITTED","UNDER_REVIEW","APPROVED","REJECTED","ACCEPTED",
  "DISBURSEMENT_PENDING","DISBURSED","ACTIVE","PARTIALLY_REPAID","OVERDUE","DEFAULTED","REPAID","CANCELLED",
] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

const transitions: Record<LoanStatus, LoanStatus[]> = {
  DRAFT: ["SUBMITTED","CANCELLED"],
  SUBMITTED: ["UNDER_REVIEW","APPROVED","REJECTED","CANCELLED"],
  UNDER_REVIEW: ["APPROVED","REJECTED","CANCELLED"],
  APPROVED: ["ACCEPTED","CANCELLED"],
  REJECTED: [],
  ACCEPTED: ["DISBURSEMENT_PENDING","CANCELLED"],
  DISBURSEMENT_PENDING: ["DISBURSED","CANCELLED"],
  DISBURSED: ["ACTIVE"],
  ACTIVE: ["PARTIALLY_REPAID","OVERDUE","REPAID","DEFAULTED"],
  PARTIALLY_REPAID: ["PARTIALLY_REPAID","OVERDUE","REPAID","DEFAULTED"],
  OVERDUE: ["PARTIALLY_REPAID","REPAID","DEFAULTED"],
  DEFAULTED: ["PARTIALLY_REPAID","REPAID"],
  REPAID: [],
  CANCELLED: [],
};

export function canTransition(from: LoanStatus, to: LoanStatus): boolean {
  return transitions[from]?.includes(to) ?? false;
}

export function assertTransition(from: LoanStatus, to: LoanStatus): void {
  if (!canTransition(from, to)) throw new Error(`Invalid loan status transition: ${from} -> ${to}`);
}
