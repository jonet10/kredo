import { MonCashAdapter, NatCashAdapter, SandboxPaymentProvider, type PaymentProviderInterface } from "../domain/payments.ts";
import { DigicelProvider, NatcomProvider, SandboxTelecomProvider, type TelecomProviderInterface } from "../domain/telecom.ts";

export type AdapterStatus = "active" | "sandbox" | "unavailable";

export interface AdapterDescriptor {
  code: string;
  name: string;
  kind: "payment" | "telecom";
  status: AdapterStatus;
  sandboxOnly: boolean;
  reason: string;
}

export const PAYMENT_ADAPTERS: Record<string, PaymentProviderInterface> = {
  sandbox: new SandboxPaymentProvider(),
  moncash: new MonCashAdapter(),
  natcash: new NatCashAdapter(),
};

export const TELECOM_ADAPTERS: Record<string, TelecomProviderInterface> = {
  sandbox_telco: new SandboxTelecomProvider(),
  digicel: new DigicelProvider(),
  natcom: new NatcomProvider(),
};

export function listAdapterDescriptors(): AdapterDescriptor[] {
  return [
    { code: "sandbox", name: "Paiement Sandbox", kind: "payment", status: "sandbox", sandboxOnly: true, reason: "Simulation uniquement." },
    { code: "moncash", name: "MonCash", kind: "payment", status: "unavailable", sandboxOnly: true, reason: "Contrat/API officielle requis." },
    { code: "natcash", name: "NatCash", kind: "payment", status: "unavailable", sandboxOnly: true, reason: "Contrat/API officielle requis." },
    { code: "sandbox_telco", name: "Telecom Sandbox", kind: "telecom", status: "sandbox", sandboxOnly: true, reason: "Simulation uniquement, aucune recharge réelle." },
    { code: "digicel", name: "Digicel", kind: "telecom", status: "unavailable", sandboxOnly: true, reason: "Contrat/API opérateur requis." },
    { code: "natcom", name: "Natcom", kind: "telecom", status: "unavailable", sandboxOnly: true, reason: "Contrat/API opérateur requis." },
  ];
}

export function getPaymentAdapter(code: string): PaymentProviderInterface {
  const adapter = PAYMENT_ADAPTERS[code];
  if (!adapter) throw new Error(`Adaptateur paiement inconnu: ${code}`);
  if (code !== "sandbox") {
    throw new Error("Adaptateur paiement indisponible: intégration officielle requise.");
  }
  return adapter;
}

export function getTelecomAdapter(code: string): TelecomProviderInterface {
  const adapter = TELECOM_ADAPTERS[code];
  if (!adapter) throw new Error(`Adaptateur telecom inconnu: ${code}`);
  if (code !== "sandbox_telco") {
    throw new Error("Adaptateur telecom indisponible: intégration opérateur officielle requise.");
  }
  return adapter;
}
