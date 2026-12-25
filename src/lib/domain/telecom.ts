export interface TelecomProviderInterface {
  readonly code: string;
  readonly name: string;
  readonly isSandbox: boolean;
  detectOperator(phone: string): "digicel" | "natcom" | "unknown";
  requestTopUp(input: { phone: string; amount: number; idempotencyKey: string }): Promise<{
    status: "sandbox_accepted" | "failed";
    reference: string;
    message: string;
  }>;
}

export class SandboxTelecomProvider implements TelecomProviderInterface {
  readonly code: string = "sandbox_telco";
  readonly name: string = "Fournisseur Telecom Sandbox (simulation)";
  readonly isSandbox: boolean = true;

  detectOperator(phone: string): "digicel" | "natcom" | "unknown" {
    const digits = phone.replace(/\D/g, "");
    if (digits.startsWith("50934") || digits.startsWith("50937")) return "digicel";
    if (digits.startsWith("50938") || digits.startsWith("50939")) return "natcom";
    return "unknown";
  }

  async requestTopUp(input: { phone: string; amount: number; idempotencyKey: string }) {
    if (!Number.isInteger(input.amount) || input.amount <= 0) {
      return { status: "failed" as const, reference: "", message: "Montant invalide." };
    }
    return {
      status: "sandbox_accepted" as const,
      reference: `SANDBOX-TOPUp-${input.idempotencyKey}`,
      message: "Simulation uniquement. Aucune recharge réelle effectuée; aucune confirmation de livraison réelle.",
    };
  }
}

// Placeholder adapters — NO invented endpoints or credentials.
export class DigicelProvider extends SandboxTelecomProvider {
  readonly code = "digicel";
  readonly name = "Digicel Haïti (adaptateur en attente de contrat/API officielle)";
}
export class NatcomProvider extends SandboxTelecomProvider {
  readonly code = "natcom";
  readonly name = "Natcom Haïti (adaptateur en attente de contrat/API officielle)";
}

