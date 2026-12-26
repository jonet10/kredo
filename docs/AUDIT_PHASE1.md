# KREDO — PHASE 1 : AUDIT TECHNIQUE COMPLET
*Date : 26/12/2026 · Périmètre : dépôt `jonet10/kredo` (`main`, commit `0678fe2`), projet Supabase `kredo-haiti` (`rrichrqyaedhlyrnsljx`), production Cloudflare `https://kredo.kredomail0.workers.dev/`*

## 1. État général
KREDO est un MVP fonctionnel connecté à un **vrai projet Supabase** (`profiles : 6`, `credit_products : 3`, `credit_applications : 2`, `loans : 1`, `ledger_journals : 3`, `ledger_entries : 9`, `wallets : 1`, `wallet_transactions : 0`, `telecom_transactions : 1`, `credit_scores : 2`, `audit_logs : 7`, `risk_events : 1`, `notifications : 6`, `support_tickets : 1`). Tous les flags `system_settings.feature_flags` sont `false` : **aucun fonds réel n'est déplacé**.

- Stack : Next.js 16.5.3 App Router, TypeScript strict, Tailwind 4, Supabase Auth + PostgreSQL + RLS, Cloudflare Workers (`@opennextjs/cloudflare`), PWA partielle.
- 15 pages UI, 16 fichiers de routes API (18 handlers), 6 migrations SQL, **29 tables**, **61 politiques RLS**, **16 fonctions SQL** (15 `SECURITY DEFINER`), 5 rôles, 15 permissions.
- Tests validés : **15/15** `tests/domain.test.ts` + **12/12** `scripts/e2e-live.mjs` = **27 tests**. Lint / typecheck / build propres.
- Production vérifiée : `/Logo.png` et `/Fond.png` = 200, login centré, Super Admin → `/admin`, nav staff uniquement, 0 erreur console.

## 2. Faits structurants (à respecter absolument)
1. **La logique financière live est en SQL**, pas en TypeScript. Les fichiers `src/lib/domain/*` (scoring, ledger, loan, engine, service, payments, telecom) sont une **implémentation de référence testée unitairement**, mais **aucune route API ne les importe** (sauf `formatHTG` et `demoLedger`). Les RPC `SECURITY DEFINER` de `20261225004216_financial_rpcs.sql` et `20261225004300_grants_rpcs.sql` sont la source de vérité.
2. **Le ledger est la source comptable** : `ledger_journals` + `ledger_entries` (immutables par trigger `prevent_ledger_mutation`, équilibrés par `assert_journal_balanced`, idempotents par `idempotency_key unique`). Les soldes opérationnels (`loans.outstanding_amount`, `wallets.borrowed_balance`...) sont **actuellement dénormalisés et mis à jour dans la même transaction** que l'écriture du journal, mais ne sont **pas dérivés du ledger** et aucun rapprochement n'existe.
3. **Comptes personnels uniquement** : pas de table `companies`, pas de `company_id`, pas de rôles métier par entreprise. `credit_products.product_type` autorise déjà `'commercial'` et `'telecom'` (non utilisés).
4. **Scoring double** : `src/lib/domain/scoring.ts` (5 niveaux, facteurs pondérés, `REVIEW`) ≠ `compute_credit_score` SQL (base 60, `v_income := 0`, pas de `REVIEW`, `level` lu depuis `credit_limits.level` et nunca promu).
5. **Telecom / Wallet / Score sont partiels** : `/api/telecom/sandbox` insère `telecom_transactions` directement (`status='succeeded'` alors que `delivered=false`, sans ledger ni wallet ni idempotence réelle) ; `wallets.available_balance`/`pending_balance` ne sont jamais modifiés, pas de `journal_id` sur `wallet_transactions` ; `credit_scores` est write-only (jamais lu par l'UI, pas de demande de révision).

## 3. Failles et écarts de sécurité à corriger (avant évolution)
| # | Constat | Impact | Correction prévue |
|---|---|---|---|
| S1 | `kyc_update` / `kyc_insert` permettent au client de mettre `status='approved'` | Auto-validation KYC → scoring faussé | Retirer UPDATE direct sur `identity_verifications` ; INSERT avec `with check (status='submitted')` ; revue uniquement par RPC staff |
| S2 | `apps_update` permet au client de modifier `status`, `fee_amount`, `total_repayable` | Altération des décisions et montants | Retirer INSERT/UPDATE directs sur `credit_applications` ; tout passe par `submit_credit_application` |
| S3 | `scores_staff` autorise `user_id = auth.uid()` | Insertion de scores arbitraires | Retirer INSERT client sur `credit_scores` ; écriture uniquement par `core_recompute_score` |
| S4 | `pay_insert`, `telecom_tx_insert`, `audit_insert` autorisent des écritures client non contrôlées | Faux reçus / fausses transactions / faux audit | Retirer INSERT direct ; RPC dédiées avec journal équilibré et audit serveur |
| S5 | `ledger_journals_admin` / `ledger_entries_admin` autorisent INSERT staff sans trigger d'équilibre | Écriture déséquilibrée possible | Trigger `AFTER INSERT` appelant `assert_journal_balanced` + révocation INSERT direct (`authenticated`) |
| S6 | `system_settings` lisible par `anon` (`using(true)` + grant SELECT anon) | Exposition de configuration interne | Révoquer SELECT `anon`, restreindre RLS à `is_staff` |
| S7 | `compute_credit_score` `SECURITY DEFINER` sans contrôle d'accès | Lecture des facteurs de risque d'autrui | Exiger `auth.uid() = p_user_id or is_staff(auth.uid()) or has_permission(...,'scores.read')` |
| S8 | `submit_credit_application` idempotence via `metadata->>'idempotency_key'` sans index unique | Doublons concurrents | Colonne `idempotency_key` + `unique(user_id, idempotency_key)` + `for update` |
| S9 | `review_credit_application` référence `v_loan.id` sur le chemin `REJECT` | Erreur PL/pgSQL possible au rejet | Correction `v_application.id` / audit sans `v_loan` |
| S10 | Rate limiter en mémoire (Map) + pas de limite sur admin/disburse/accept | Contournement multi-isolates Workers | RPC `core_check_rate_limit` distribuée (PostgreSQL atomique) + `assertSameOrigin` sur POST |
| S11 | Export CSV sans auth si env Supabase absente ; pas de MFA admin | Exposition / élévation de privilèges | Auth obligatoire + MFA admin implémenté et activable par flag `require_admin_mfa` |
| S12 | `loans_staff` (ALL), `apps_update`, statuts modifiables directement | Contournement machine à états | Révoquer UPDATE/DELETE directs sur `loans`, `disbursements`, `loan_payments`, `wallets`, `wallet_transactions`, `payment_transactions`, `credit_limits` ; tout par RPC |

## 4. Inventaire des capacités réutilisables
- **KREDO CORE existant** : `profiles`, `user_roles` / `permissions` / `role_permissions` / `user_role_assignments`, `identity_verifications`, `credit_limits`, `credit_scores`, `notifications`, `audit_logs`, `risk_events`, `support_tickets`, `system_settings`, `ledger_accounts` (9 comptes), `ledger_journals`, `ledger_entries`, `_insert_balanced_journal`, `post_ledger_journal`, `assert_journal_balanced`.
- **Microcredit existant** : 3 produits `EMERGENCY_*`, `credit_applications`, `loans` (14 statuts), `loan_schedules`, `disbursements`, `loan_payments`, RPC `submit_credit_application`, `review_credit_application`, `client_accept_loan`, `sandbox_disburse_loan`, `sandbox_repay_loan`, `transition_loan_status`.
- **Telecom existant** : `telecom_providers` (sandbox_telco actif, digicel/natcom inactifs), `telecom_transactions`, `TelecomProviderInterface` + stubs `DigicelProvider`/`NatcomProvider`, `/api/telecom/sandbox`, `/telecom`.
- **Wallet existant** : `wallets` (1/user, non-custodial), `wallet_transactions`, compte ledger `2100` (non utilisé), `payment_providers` (sandbox actif, moncash/natcash/bank_transfer inactifs), `payment_transactions` (non écrit), `PaymentProviderInterface` + stubs.
- **Score existant** : `credit_scores` (historique append-only), `compute_credit_score`, `system_settings.credit_limits` (5 niveaux), `credit_limits.level`.

## 5. Écarts fonctionnels par module cible
| Module | Manque principal |
|---|---|
| Microcredit (5 catégories) | Taxonomie `personal`, `health`, `education`, `family` absente ; `product_type` CHECK limité ; frais/pénalités non appliqués au remboursement ; pas d'échéancier multi-échéances ni de gestion `OVERDUE`/`DEFAULTED` ; pas de reçus téléchargeables structurés |
| Business | Aucune entité entreprise, KYC entreprise, rôles métier (propriétaire/gestionnaire/comptable/employé), dossier financier, produits `stock`/`working_capital`/`equipment`/`development`/`seasonal`, séparation personal/business |
| Telecom | Pas de catalogue d'offres (minutes/forfait Internet/mixte), pas d'adaptateur câblé, pas d'éligibilité/limites/risque, pas d'écriture ledger/wallet, pas de idempotence réelle ni journalisation d'erreur, statut « succeeded » trompeur |
| Wallet | Pas d'API unifiée, `available_balance`/`pending_balance` inactifs, pas de `journal_id` ni `balance_after`, pas de rapprochement avec compte `2100`, pas de réservation/export structuré, pas de séparation « suivi comptable / crédits / fonds réels détenus » |
| Score | 5 niveaux non configurables en table, pas de `score_review_requests`, pas de recalcul sur événement vérifié, pas de `model_version`, pas d'UI de consultation/explication, pas de mesure anti-manipulation |

## 6. Écarts UI / i18n / devises
- **Langues** : `html lang="fr"` fixe, aucun catalogue de traduction, aucun sélecteur ; `profiles.language` collecté à l'inscription mais jamais lu. FR / Kreyòl / EN à implémenter.
- **Devises** : `money.ts` HTG entier uniquement ; USD absent (affichage indicatif seulement, le ledger reste en HTG tant qu'aucune réglementation FX n'est en place).
- **Navigation** : liste plate de 9 liens client / 3 staff, aucun regroupement par module, aucun statut explicite « en attente de partenariat / agrément », pas de menu mobile dédié, tables sans scroll horizontal.
- **PWA** : icônes SVG uniquement, pas de service worker ni icônes PNG 192/512.

## 7. Conclusion de l'audit
Le socle (auth, RLS, RBAC, ledger immuable, idempotence, machine à états, sandbox, audit) est **sain et réutilisable**. L'évolution vers 5 modules doit se faire **par-dessus KREDO CORE**, en corrigeant d'abord les failles S1–S12, sans recréer de ledger ni de portefeuille, sans activer de flux réel, et sans toucher aux 27 tests existants.
