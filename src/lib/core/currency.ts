export type CurrencyCode = "HTG" | "USD";

export const HTG_PER_USD_DEFAULT = 132;

export function formatHTG(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString("fr-FR")} HTG`;
}

export function formatUSDFromHTG(amountHTG: number, htgPerUsd: number = HTG_PER_USD_DEFAULT): string {
  const rate = Number.isFinite(htgPerUsd) && htgPerUsd > 0 ? htgPerUsd : HTG_PER_USD_DEFAULT;
  const usd = (Number.isFinite(amountHTG) ? amountHTG : 0) / rate;
  return `${usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
}

export function formatMoney(amountHTG: number, display: CurrencyCode, htgPerUsd?: number): string {
  if (display === "USD") return `${formatUSDFromHTG(amountHTG, htgPerUsd)} (indicatif)`;
  return formatHTG(amountHTG);
}

export function parseHTG(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n);
}
