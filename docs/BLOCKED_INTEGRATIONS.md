# Intégrations réelles encore bloquées par les autorisations

| Intégration | État | Blocage | Adaptateur |
|---|---|---|---|
| MonCash (décaissement & collecte) | Bloqué | Contrat officiel, documentation API, agrément/autorisation de paiement | `MonCashAdapter` (sandbox) |
| NatCash (décaissement & collecte) | Bloqué | Contrat officiel, documentation API, autorisation | `NatCashAdapter` (sandbox) |
| Digicel Haïti (recharge crédit/data) | Bloqué | Contrat commercial, API officielle, autorisation de distribution | `DigicelProvider` (sandbox) |
| Natcom Haïti (recharge crédit/data) | Bloqué | Contrat commercial, API officielle | `NatcomProvider` (sandbox) |
| Virement bancaire / banques partenaires | Bloqué | Convention bancaire, KYC/AML, rapprochement | À implémenter |
| Portefeuille réglementé (dépôt/garde de fonds) | Bloqué | Agrément émetteur de monnaie électronique / institution financière | `wallet` suivi uniquement |
| KYC fournisseur externe / vérification biométrique | Bloqué | Fournisseur agréé, base réglementaire, consentement | À implémenter |
| SMS / WhatsApp Business | Bloqué | Fournisseur officiel, consentement, modèle de messages sans données sensibles | In-app uniquement |
| Marketplace de financement | Bloqué | Validation juridique (interdiction particuliers prêteurs/dépôts) | Feature flag `marketplace=false` |
| Microcrédit commercial | Désactivé MVP | politiques de risque & validation produit | Feature flag dédié |

Aucun endpoint ni identifiant n'a été inventé. Les adaptateurs en place retournent explicitement des statuts sandbox et n'effectuent aucune opération réelle.
