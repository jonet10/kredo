export type ModuleCode = "microcredit" | "business" | "telecom" | "wallet" | "score";
export type ModuleStatus = "active" | "sandbox" | "unavailable" | "coming_soon";

export interface ModuleLabels {
  fr: string;
  ht: string;
  en: string;
}

export interface ModuleRegistryEntry {
  code: ModuleCode;
  name: ModuleLabels;
  description: ModuleLabels;
  status: ModuleStatus;
  sandboxOnly: boolean;
  dependsOn: string[];
  blockedReason?: string | null;
}

export const MODULE_REGISTRY: ModuleRegistryEntry[] = [
  {
    code: "microcredit",
    name: { fr: "KREDO Microcrédit", ht: "KREDO Mikrokredi", en: "KREDO Microcredit" },
    description: {
      fr: "Microcrédit responsable en 5 catégories avec décision humaine.",
      ht: "Mikrokredi responsab nan 5 kategori ak desizyon imen.",
      en: "Responsible microcredit in 5 categories with human decision.",
    },
    status: "active",
    sandboxOnly: false,
    dependsOn: ["score", "wallet"],
  },
  {
    code: "business",
    name: { fr: "KREDO Business", ht: "KREDO Biznis", en: "KREDO Business" },
    description: {
      fr: "Financement professionnel pour entreprises vérifiées.",
      ht: "Finansman pwofesyonèl pou antrepriz verifye.",
      en: "Professional financing for verified businesses.",
    },
    status: "active",
    sandboxOnly: false,
    dependsOn: ["score", "wallet", "microcredit"],
  },
  {
    code: "telecom",
    name: { fr: "KREDO Telecom", ht: "KREDO Telecom", en: "KREDO Telecom" },
    description: {
      fr: "Recharge mobile via offre catalogue (sandbox jusqu'à intégration officielle).",
      ht: "Rechaj mobil atravè katalòg òf (sandbox jiskaske entegrasyon ofisyèl).",
      en: "Mobile top-up via catalog offers (sandbox until official integration).",
    },
    status: "sandbox",
    sandboxOnly: true,
    dependsOn: ["wallet", "score"],
    blockedReason: "Aucune intégration opérateur réelle active.",
  },
  {
    code: "wallet",
    name: { fr: "KREDO Wallet", ht: "KREDO Wallet", en: "KREDO Wallet" },
    description: {
      fr: "Portefeuille de suivi et de crédits (non custodial).",
      ht: "Pòtfolyo swivi ak kredi (pa kistodyal).",
      en: "Tracking and credit wallet (non-custodial).",
    },
    status: "active",
    sandboxOnly: false,
    dependsOn: [],
  },
  {
    code: "score",
    name: { fr: "KREDO Score", ht: "KREDO Score", en: "KREDO Score" },
    description: {
      fr: "Score de confiance explicable, non discriminatoire.",
      ht: "Nòt konfyans ki eksplike, ki pa diskriminatwa.",
      en: "Explainable, non-discriminatory trust score.",
    },
    status: "active",
    sandboxOnly: false,
    dependsOn: [],
  },
];

export function getModule(code: string): ModuleRegistryEntry | undefined {
  return MODULE_REGISTRY.find((m) => m.code === code);
}

export function assertNoP2P(code: string): void {
  const blocked = ["p2p", "peer_to_peer", "marketplace", "lending_marketplace"];
  if (blocked.includes(code.toLowerCase())) {
    throw new Error("P2P/marketplace interdit par la politique KREDO.");
  }
}

export function moduleLabel(code: ModuleCode, lang: "fr" | "ht" | "en"): string {
  return getModule(code)?.name[lang] ?? code;
}
