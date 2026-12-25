export interface PaymentProviderInterface {
  readonly code: string;
  readonly name: string;
  readonly isSandbox: boolean;
  charge(input: { amount: number; idempotencyKey: string; reference: string }): Promise<{
    status: "sandbox_only" | "failed";
    message: string;
  }>;
  disburse(input: { amount: number; idempotencyKey: string; reference: string }): Promise<{
    status: "sandbox_only" | "failed";
    message: string;
  }>;
}

export class SandboxPaymentProvider implements PaymentProviderInterface {
  readonly code: string = "sandbox";
  readonly name: string = "Paiement Sandbox (simulation)";
  readonly isSandbox: boolean = true;
  async charge(input: { amount: number; idempotencyKey: string; reference: string }) { void input; return { status: "sandbox_only" as const, message: "Aucun paiement réel confirmé." }; }
  async disburse(input: { amount: number; idempotencyKey: string; reference: string }) { void input; return { status: "sandbox_only" as const, message: "Aucun décaissement réel effectué." }; }
}

// Placeholder adapters — require official API documentation, contract and credentials.
export class MonCashAdapter extends SandboxPaymentProvider {
  readonly code = "moncash";
  readonly name = "MonCash (adaptateur en attente d'autorisation/API officielle)";
}
export class NatCashAdapter extends SandboxPaymentProvider {
  readonly code = "natcash";
  readonly name = "NatCash (adaptateur en attente d'autorisation/API officielle)";
}


