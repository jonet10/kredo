export type Role = "client" | "admin" | "credit_agent" | "finance_manager" | "partner";

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  kycStatus: "pending" | "submitted" | "approved" | "rejected";
  creditLevel: number;
  creditLimit: number;
  availableCredit: number;
}

export interface CreditProduct {
  id: string;
  code: string;
  name: string;
  description: string;
  minAmount: number;
  maxAmount: number;
  minTermDays: number;
  maxTermDays: number;
  feeType: "flat" | "percent";
  feeValue: number;
  amountPresets: number[];
  isActive: boolean;
}

export interface LoanApplication {
  id: string;
  userId: string;
  productId: string;
  amount: number;
  termDays: number;
  feeAmount: number;
  totalRepayable: number;
  status: "SUBMITTED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED";
  decisionReason?: string;
  createdAt: string;
}

export interface Loan {
  id: string;
  userId: string;
  applicationId: string;
  productName: string;
  principal: number;
  fee: number;
  totalDue: number;
  totalPaid: number;
  outstanding: number;
  termDays: number;
  status: "ACTIVE" | "PARTIALLY_REPAID" | "REPAID" | "OVERDUE" | "DISBURSEMENT_PENDING";
  dueDate: string;
  createdAt: string;
  nextDueAmount: number;
}

export interface LedgerEntry {
  id: string;
  date: string;
  journal: string;
  account: string;
  debit: number;
  credit: number;
  memo: string;
}

export const demoUser: DemoUser = {
  id: "demo-user-1",
  name: "Marie Jean",
  email: "marie.jean@example.ht",
  phone: "+509 34 00 0000",
  role: "client",
  kycStatus: "approved",
  creditLevel: 3,
  creditLimit: 1500,
  availableCredit: 1500,
};

export const demoProducts: CreditProduct[] = [
  { id: "p1", code: "EMERGENCY_7D", name: "Microcrédit d'urgence 7 jours", description: "Pour une urgence immédiate. Remboursement en 7 jours.", minAmount: 250, maxAmount: 1500, minTermDays: 7, maxTermDays: 7, feeType: "flat", feeValue: 250, amountPresets: [250,500,1000,1500], isActive: true },
  { id: "p2", code: "EMERGENCY_14D", name: "Microcrédit d'urgence 14 jours", description: "Plus de souplesse, remboursement en 14 jours.", minAmount: 500, maxAmount: 3000, minTermDays: 14, maxTermDays: 14, feeType: "percent", feeValue: 10, amountPresets: [500,1000,1500,2000,3000], isActive: true },
  { id: "p3", code: "EMERGENCY_30D", name: "Microcrédit 30 jours", description: "Pour les besoins plus importants, sur 30 jours.", minAmount: 1000, maxAmount: 5000, minTermDays: 30, maxTermDays: 30, feeType: "percent", feeValue: 12, amountPresets: [1000,1500,2000,3000,5000], isActive: true },
];

export const demoLoans: Loan[] = [
  { id: "loan-001", userId: "demo-user-1", applicationId: "app-001", productName: "Microcrédit d'urgence 7 jours", principal: 1500, fee: 250, totalDue: 1750, totalPaid: 0, outstanding: 1750, termDays: 7, status: "ACTIVE", dueDate: "2026-12-31", createdAt: "2026-12-24", nextDueAmount: 1750 },
  { id: "loan-000", userId: "demo-user-1", applicationId: "app-000", productName: "Microcrédit d'urgence 7 jours", principal: 500, fee: 100, totalDue: 600, totalPaid: 600, outstanding: 0, termDays: 7, status: "REPAID", dueDate: "2026-12-10", createdAt: "2026-12-03", nextDueAmount: 0 },
];

export const demoApplications: LoanApplication[] = [
  { id: "app-001", userId: "demo-user-1", productId: "p1", amount: 1500, termDays: 7, feeAmount: 250, totalRepayable: 1750, status: "APPROVED", decisionReason: "Profil éligible. KYC vérifié. Capacité de remboursement suffisante.", createdAt: "2026-12-24" },
  { id: "app-002", userId: "demo-user-2", productId: "p1", amount: 1000, termDays: 7, feeAmount: 200, totalRepayable: 1200, status: "UNDER_REVIEW", createdAt: "2026-12-25" },
  { id: "app-003", userId: "demo-user-3", productId: "p2", amount: 3000, termDays: 14, feeAmount: 300, totalRepayable: 3300, status: "SUBMITTED", createdAt: "2026-12-25" },
];

export const demoAdminStats = {
  totalClients: 128,
  verifiedClients: 84,
  pendingApplications: 12,
  activeLoans: 37,
  totalDisbursed: 245000,
  totalRepaid: 198500,
  overdueAmount: 18250,
  repaymentRate: 92.4,
  outstandingPortfolio: 46500,
  availableFunds: 0, // no real funds in demo
};

export const demoLedger: LedgerEntry[] = [
  { id:"l1", date:"2026-12-24", journal:"J-001", account:"1100 Prêts clients - principal", debit:1500, credit:0, memo:"Décaissement prêt loan-001 (sandbox)" },
  { id:"l2", date:"2026-12-24", journal:"J-001", account:"1000 Caisse/Tresorerie partenaire", debit:0, credit:1500, memo:"Décaissement prêt loan-001 (sandbox)" },
  { id:"l3", date:"2026-12-24", journal:"J-001", account:"1101 Prêts clients - frais", debit:250, credit:0, memo:"Frais prêt loan-001" },
  { id:"l4", date:"2026-12-24", journal:"J-001", account:"4000 Revenus de frais", debit:0, credit:250, memo:"Frais prêt loan-001" },
  { id:"l5", date:"2026-12-10", journal:"J-000", account:"1000 Caisse/Tresorerie partenaire", debit:600, credit:0, memo:"Remboursement loan-000 (sandbox)" },
  { id:"l6", date:"2026-12-10", journal:"J-000", account:"1100 Prêts clients - principal", debit:0, credit:500, memo:"Remboursement principal loan-000" },
  { id:"l7", date:"2026-12-10", journal:"J-000", account:"1101 Prêts clients - frais", debit:0, credit:100, memo:"Remboursement frais loan-000" },
];
