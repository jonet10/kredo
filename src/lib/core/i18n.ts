export type Lang = "fr" | "ht" | "en";

type Dict = Record<string, string>;

const fr: Dict = {
  "nav.dashboard": "Tableau de bord",
  "nav.apply": "Demander un crédit",
  "nav.loans": "Mes prêts",
  "nav.wallet": "Portefeuille",
  "nav.telecom": "Télécom",
  "nav.score": "Score",
  "nav.business": "Business",
  "nav.disputes": "Litiges",
  "nav.history": "Historique",
  "nav.notifications": "Notifications",
  "nav.profile": "Profil",
  "nav.support": "Support",
  "nav.admin": "Administration",
  "status.active": "Actif",
  "status.sandbox": "Sandbox",
  "status.unavailable": "Indisponible",
  "status.coming_soon": "Bientôt disponible",
  "common.loading": "Chargement...",
  "common.error": "Une erreur est survenue.",
  "common.sandbox_notice": "Mode sandbox : aucune opération réelle.",
};

const ht: Dict = {
  "nav.dashboard": "Tablo",
  "nav.apply": "Mande kredi",
  "nav.loans": "Prè mwen",
  "nav.wallet": "Pòtfolyo",
  "nav.telecom": "Telecom",
  "nav.score": "Nòt",
  "nav.business": "Biznis",
  "nav.disputes": "Litij",
  "nav.history": "Istwa",
  "nav.notifications": "Notifikasyon",
  "nav.profile": "Pwofil",
  "nav.support": "Sipò",
  "nav.admin": "Administrasyon",
  "status.active": "Aktif",
  "status.sandbox": "Sandbox",
  "status.unavailable": "Pa disponib",
  "status.coming_soon": "Byento",
  "common.loading": "Ap chaje...",
  "common.error": "Gen yon erè.",
  "common.sandbox_notice": "Mòd sandbox: pa gen okenn operasyon reyèl.",
};

const en: Dict = {
  "nav.dashboard": "Dashboard",
  "nav.apply": "Apply for credit",
  "nav.loans": "My loans",
  "nav.wallet": "Wallet",
  "nav.telecom": "Telecom",
  "nav.score": "Score",
  "nav.business": "Business",
  "nav.disputes": "Disputes",
  "nav.history": "History",
  "nav.notifications": "Notifications",
  "nav.profile": "Profile",
  "nav.support": "Support",
  "nav.admin": "Administration",
  "status.active": "Active",
  "status.sandbox": "Sandbox",
  "status.unavailable": "Unavailable",
  "status.coming_soon": "Coming soon",
  "common.loading": "Loading...",
  "common.error": "An error occurred.",
  "common.sandbox_notice": "Sandbox mode: no real operations.",
};

const catalogs: Record<Lang, Dict> = { fr, ht, en };

export function normalizeLang(value: unknown): Lang {
  if (value === "ht" || value === "en" || value === "fr") return value;
  // tolerate legacy values
  if (typeof value === "string") {
    const v = value.toLowerCase();
    if (v.startsWith("ht") || v.includes("krey")) return "ht";
    if (v.startsWith("en")) return "en";
  }
  return "fr";
}

export function t(key: string, lang: Lang = "fr"): string {
  return catalogs[lang][key] ?? catalogs.fr[key] ?? key;
}

export function getCatalog(lang: Lang): Dict {
  return catalogs[lang];
}
