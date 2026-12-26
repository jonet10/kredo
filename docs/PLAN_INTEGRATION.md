# KREDO — PHASE 3 : PLAN D'INTÉGRATION PROGRESSIF
*26/12/2026 · Aucune fonctionnalité existante supprimée · 27 tests conservés · P2P exclu*

## Étape 0 — Sauvegarde et garde-fous
- Snapshot logique des 29 tables (export JSON via API Supabase service role) avant migration.
- Fichier `supabase/rollback/20261226_rollback.sql` (restauration additive : suppression des nouvelles tables/colonnes/fonctions, réactivation des grants initiaux si besoin).
- Aucune modification de l'URL de production ni des secrets ; `npm run deploy` **non exécuté** sans validation explicite.

## Étape 1 — Migrations SQL versionnées (additives)
| Fichier | Contenu |
|---|---|
| `20261226000100_core_hardening.sql` | Correction S1–S12 : révocation des écritures client sensibles, `with check` KYC `submitted`, trigger `enforce_journal_balanced_on_insert`, `FORCE ROW LEVEL SECURITY` sur ledger/comptes, `system_settings` non-anon, unique `(user_id, idempotency_key)` sur `credit_applications`, correction `review_credit_application` (rejet), `core_check_rate_limit` + `rate_limit_counters`, `assertSameOrigin` côté API, extension `product_type` CHECK (5 catégories perso + 5 business + telecom + commercial), colonnes `company_id` / `category` / `idempotency_key` / `journal_id` / `balance_after` / `model_version`, `core_modules`, `fee_rules`, `score_levels`, `score_review_requests`, `disputes`, nouveaux comptes ledger |
| `20261226000200_business.sql` | `companies`, `company_establishments`, `company_members`, `company_kyc`, `company_financials`, RLS dédiée, RPC `core_create_company`, `core_manage_company_member`, `core_submit_company_kyc`, `core_review_company_kyc`, `core_upsert_company_financials`, `core_submit_business_application` (via `submit_credit_application` étendu) |
| `20261226000300_wallet_telecom_score.sql` | `telecom_offers`, extension `telecom_transactions`, `core_telecom_order`, `core_telecom_reverse`, `core_post_financial_operation`, `core_wallet_hold`, `core_wallet_release`, `core_wallet_reconcile`, `core_wallet_statement`, `core_recompute_score`, `core_request_score_review`, `core_decide_score_review`, `core_accrue_penalty`, `core_refresh_loan_status`, `core_open_dispute`, `core_resolve_dispute`, `core_verify_webhook_signature` |
| `20261226000400_seed_modules.sql` | 5 catégories microcrédit + 5 produits business + offres telecom sandbox + 5 `score_levels` + `core_modules` (statuts explicites) + `fee_rules` + permissions étendues + `system_settings` (`score_model`, `require_admin_mfa`, `usd_display_rate` indicatif). `on conflict do nothing`, aucune donnée existante modifiée. |

## Étape 2 — KREDO CORE TypeScript (`src/lib/core/`)
| Fichier | Rôle |
|---|---|
| `modules.ts` | Registre des 5 modules + statut (`active`, `sandbox`, `unavailable`, `coming_soon`), dépendances `feature_flags`, motifs de blocage, libellés FR/HT/EN |
| `i18n.ts` | Catalogues `fr`, `ht`, `en` + `useLanguage()` + `t()` ; sélecteur de langue synchronisé avec `profiles.language` |
| `currency.ts` | HTG entier source de vérité ; affichage USD indicatif (taux `system_settings`), jamais d'écriture USD |
| `permissions.ts` | Matrice RBAC centralisée (staff + entreprise), utilisée côté serveur et pour le masquage UI |
| `adapters.ts` | Registre adaptateurs paiement/télécom basé sur `domain/payments.ts` et `domain/telecom.ts` ; blocage strict si inactif/sandbox |
| `security.ts` | `assertSameOrigin`, `requirePermission`, `coreRateLimit` (déléguant à la RPC distribuée avec repli mémoire) |
| `api.ts` | `coreFetch` typé + gestion d'erreurs standardisée |

## Étape 3 — API (conservation des 16 routes existantes)
- **Étendues sans rupture** : `/api/telecom/sandbox` (délègue à `core_telecom_order` en conservant la forme de réponse), `/api/me` (ajout `modules`, `score`, `companies`, `mfaRequired`, `displayCurrency` sans retirer de champ).
- **Nouvelles routes** :
  - `/api/core/modules` (GET), `/api/core/overview` (GET unifié), `/api/core/catalog` (GET produits/offres/niveaux)
  - `/api/core/scores` (GET), `/api/core/scores/review` (GET/POST), `/api/core/disputes` (GET/POST)
  - `/api/core/business/companies` (GET/POST), `/api/core/business/companies/[id]` (GET), `/api/core/business/companies/[id]/members` (POST), `/api/core/business/companies/[id]/kyc` (POST), `/api/core/business/companies/[id]/financials` (POST)
  - `/api/core/telecom/offers` (GET), `/api/core/telecom/orders` (GET/POST)
  - `/api/core/wallet` (GET), `/api/core/wallet/statement` (GET CSV/JSON), `/api/core/wallet/hold` (POST)
  - `/api/core/admin/modules` (GET/PATCH), `/api/core/admin/companies` (GET), `/api/core/admin/scores` (GET), `/api/core/admin/disputes` (GET/POST), `/api/core/admin/products` (GET/PATCH), `/api/core/admin/limits` (POST), `/api/core/admin/audit` (GET)
  - `/api/core/auth/mfa` (POST enroll/challenge/verify, activable par `require_admin_mfa`)

## Étape 4 — UI (identité visuelle conservée : `/Logo.png`, `/Fond.png`, vert émeraude, texte noir)
- `AppShell` : navigation groupée par 5 modules + liens CORE, **séparation client/staff maintenue**, sélecteur langue FR/Kreyòl/EN, affichage HTG/USD, statuts explicites par module, responsive Android (nav scrollable/bottom bar, tables avec `overflow-x:auto`).
- `/dashboard` : vue d'ensemble financière unifiée (portefeuille, crédit personnel, financement Business, Telecom, Score, dernières transactions, notifications, remboursements à venir) + tuiles des 5 modules avec statut.
- Nouvelles pages : `/business`, `/business/[id]`, `/score`, `/disputes`, `/admin/modules`, `/admin/companies`, `/admin/scores`, `/admin/disputes`, `/admin/products`, `/admin/audit`.
- Pages existantes enrichies sans suppression : `/apply` (catégories + devis transparent), `/loans` (reçus, échéances, pénalités), `/wallet` (3 soldes distincts + export), `/telecom` (offres + statut sandbox), `/admin` (modules/score/litiges), `/admin/finance` (rapprochement ledger).

## Étape 5 — Sécurité & conformité
- Vérification RLS par table, test de non-contournement client (`kyc`, `scores`, `apps`, `ledger`, `wallets`, `audit`), `FORCE ROW LEVEL SECURITY` sur tables financières.
- `assertSameOrigin` sur toutes les mutations, rate limit distribué, MFA admin implémenté et activable, audit de toute action sensible, webhook HMAC (futur), séparation sandbox/production par `feature_flags`.

## Étape 6 — Tests (27 existants intacts)
- `tests/domain.test.ts` : **inchangé (15 tests)**.
- `tests/core.test.ts` (nouveau) : registre 5 modules & P2P exclu, i18n FR/HT/EN, devise HTG/USD affichage, matrice RBAC (client vs staff vs rôles entreprise), ledger équilibré/idempotent, scoring 5 niveaux & explicabilité, limites, interactions Microcredit→Wallet→Score, Business→Score, Telecom→Wallet→Score, erreurs adaptateurs (opérateur inactif), RLS/grants SQL (assertions statiques), CSRF/origine, flags sandbox.
- `scripts/e2e-live.mjs` : **inchangé (12 checks)** ; ajout `scripts/e2e-modules.mjs` pour les nouveaux parcours (non destructif, sandbox uniquement).
- Commandes : `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:e2e` (serveur local).

## Étape 7 — Documentation & déploiement
- `docs/AUDIT_PHASE1.md`, `docs/ARCHITECTURE_MODULAIRE.md`, `docs/PLAN_INTEGRATION.md`, `docs/RAPPORT_FINAL.md`, `docs/DEPLOYMENT_ROLLBACK.md`.
- Mise à jour `PROJECT_STATUS.md`, `README.md`, `docs/API.md`, `docs/SECURITY_REPORT.md`, `docs/TEST_REPORT.md`.
- **Déploiement production `https://kredo.kredomail0.workers.dev/` uniquement après validation explicite** : push `jonet10/kredo` `main`, `wrangler whoami` = `kredomail0@gmail.com`, `npm run deploy`, vérification `/`, `/login`, `/dashboard`, `/admin`, modules, 0 erreur console ; rollback = redéploiement commit `0678fe2` + `supabase/rollback/20261226_rollback.sql`.
