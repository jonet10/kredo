export interface LedgerLine {
  account: string;
  debit: number;
  credit: number;
}
export interface Journal {
  idempotencyKey: string;
  description: string;
  lines: LedgerLine[];
}

export function assertBalanced(lines: LedgerLine[]): void {
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  if (debit <= 0 || debit !== credit) {
    throw new Error(`Journal deséquilibré: débit=${debit}, crédit=${credit}`);
  }
  for (const l of lines) {
    if (!Number.isInteger(l.debit) || !Number.isInteger(l.credit) || l.debit < 0 || l.credit < 0) {
      throw new Error("Montants du grand livre invalides (entiers >= 0 requis).");
    }
    if (!((l.debit === 0 && l.credit > 0) || (l.credit === 0 && l.debit > 0))) {
      throw new Error("Chaque ligne doit être soit débit, soit crédit.");
    }
  }
}

function cleanLines(lines: LedgerLine[]): LedgerLine[] {
  return lines.filter((l) => l.debit > 0 || l.credit > 0);
}

export function disbursementJournal(principal: number, fee: number, ref: string): Journal {
  return {
    idempotencyKey: `disburse:${ref}`,
    description: `Décaissement prêt ${ref} (sandbox)`,
    lines: cleanLines([
      { account: "1100", debit: principal, credit: 0 },
      { account: "1101", debit: fee, credit: 0 },
      { account: "1000", debit: 0, credit: principal },
      { account: "4000", debit: 0, credit: fee },
    ]),
  };
}

export function repaymentJournal(principal: number, fee: number, penalty: number, ref: string): Journal {
  return {
    idempotencyKey: `repay:${ref}`,
    description: `Remboursement ${ref} (sandbox)`,
    lines: cleanLines([
      { account: "1000", debit: principal + fee + penalty, credit: 0 },
      { account: "1100", debit: 0, credit: principal },
      { account: "1101", debit: 0, credit: fee },
      { account: "4100", debit: 0, credit: penalty },
    ]),
  };
}
