export const CURRENCY = "HTG" as const;

export function formatHTG(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  return new Intl.NumberFormat("fr-HT", { style: "currency", currency: "HTG", maximumFractionDigits: 0 }).format(safe);
}

export function parseHTG(input: string | number): number {
  if (typeof input === "number") return Math.trunc(input);
  const cleaned = String(input).replace(/[^0-9-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

export function calcFlatFee(principal: number, feeType: "flat" | "percent", feeValue: number): number {
  if (feeType === "percent") return Math.round((principal * feeValue) / 100);
  return Math.trunc(feeValue);
}

export function calcTotalDue(principal: number, fee: number, penalty = 0): number {
  return Math.trunc(principal) + Math.trunc(fee) + Math.trunc(penalty);
}
