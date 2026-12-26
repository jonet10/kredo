# KREDO — PHASE 2 : ARCHITECTURE CIBLE (KREDO CORE + 5 MODULES)
*26/12/2026 · Module P2P **exclu définitivement** (aucune marketplace de prêteurs, aucun financement entre particuliers)*

## 1. Principe directeur : un seul moteur, cinq modules
Tous les modules consomment **KREDO CORE** : identité/auth/RBAC, KYC, niveaux de confiance, scoring, limites, portefeuille de suivi, ledger double-entry, journalisation, notifications, litiges, rapports, API internes sécurisées.

```
                    ┌──────────────────────── UI unifiée (FR / HT / EN · HTG + affichage USD) ───────────────────────┐
                    │  Vue d'ensemble │ Navigation 5 modules │ Statuts explicites │ Back-office moindre privilège    │
                    └───────────────────────────────┬──────────────────────────────────────────────────────────────┘
                                                    │ API internes (JWT Supabase + RBAC + origine + rate limit distribué)
   ┌────────────────┬──────────────────┬────────────┴───────────┬────────────────────┬─────────────────┐
   │ 1. MICROCREDIT │ 2. BUSINESS      │ 3. TELECOM             │ 4. WALLET          │ 5. SCORE        │
   │ 5 catégories   │ Entreprises      │ Offres + adaptateurs   │ Suivi unifié       │ 5 niveaux       │
   │ perso          │ 4 rôles métier   │ Digicel/Natcom (OFF)   │ non-custodial      │ explicable      │
   │ simulation     │ 5 produits       │ sandbox identifié      │ journal-backed     │ révisable       │
   └───────┬────────┴────────┬─────────┴───────────┬────────────┴─────────┬──────────┴─────────┬───────┘
           └────────────────┴─────────────────────┴──────────┬───────────┴──────────────────┘
                                                             ▼
      ┌──────────────────────────── KREDO CORE (unique source de vérité) ────────────────────────────┐
      │ auth/RBAC · profils · entreprises · KYC · score · limites · ledger · wallet · transactions    │
      │ frais/commissions · notifications · audit · litiges · rapports · registre modules · flags     │
      │ Règle : aucune variation de solde sans écriture journalière équilibrée, idempotente, auditée  │
      └────────────────────────────────────────────┬────────────────────────────────────────────────┘
                                                   ▼
                     PostgreSQL / Supabase (RLS sur toute table, RPC SECURITY DEFINER)
```

## 2. KREDO CORE — périmètre et invariants
| Responsabilité | Implémentation |
|---|---|
| Identité & accès | `profiles`, `user_roles`, `permissions`, `role_permissions`, `user_role_assignments` + `company_members` (rôles par entreprise) ; `getAuthContext()` serveur + `hasPermission()` |
| KYC | `identity_verifications` (personne) + `company_kyc` (entreprise) ; **écriture client limitée à `status='submitted'`**, revue par RPC staff uniquement |
| Confiance & risque | `score_levels` (5 niveaux configurables), `credit_scores` (historique horodaté + `model_version`), `core_recompute_score`, `score_review_requests`, `risk_events`, `credit_limits` |
| Portefeuille | `wallets` (1 personnel + 1 par entreprise, non-custodial) lié au compte ledger `2100`, `wallet_transactions` avec `journal_id`, `idempotency_key`, `balance_after` |
| Ledger (source de vérité) | `ledger_accounts`, `ledger_journals`, `ledger_entries` ; `_insert_balanced_journal` seul point d'écriture ; trigger `AFTER INSERT` garantissant l'équilibre ; immutabilité `BEFORE UPDATE/DELETE` |
| Opérations | RPC atomiques : `core_post_financial_operation` (microcrédit), `business_*`, `telecom_*`, `wallet_*`, `score_*`, `dispute_*` |
| Frais / commissions | `fee_rules` (par module/opération) + plan comptable étendu (`4200` commissions, `1201` règlements en attente) ; calculation serveur avant journal |
| Limites | `credit_limits` réconcilié à chaque décaissement/remboursement ; `core_check_limit` avant toute opération |
| Notifications / audit / litiges | `notifications`, `audit_logs` (serveur uniquement), `disputes`, `rate_limit_counters` distribuée |

**Invariants obligatoires**
1. `sum(debit) = sum(credit) > 0` pour chaque journal ; une seule ligne `debit` ou `credit` par ligne ; comptes actifs ; devise HTG entière.
2. Toute opération financière possède une `idempotency_key` (≥ 8 caractères) persistée en base avec contrainte `UNIQUE` ; rejeu = réponse identique, sans double écriture.
3. Aucun `UPDATE` direct de solde depuis une API ou un client ; uniquement dans une RPC `SECURITY DEFINER` qui écrit le journal **et** met à jour les solde miroirs dans la même transaction.
4. `service_role` n'est utilisé qu'après validation JWT + permission serveur ; `anon` ne lit que les catalogues publics et les statuts de modules.
5. Flags `feature_flags` et `core_modules` : tout ce qui n'est pas autorisé/intégré est affiché **sandbox / indisponible**, jamais « actif ».

## 3. Module 1 — KREDO MICROCREDIT
- **Catégories** : `emergency` (existant), `personal`, `health`, `education`, `family` ; colonne `credit_products.category` + `product_type` étendu. Chaque produit : min/max, durée, frais (`flat`/`percent`), pénalité plafonnée et conforme, KYC requis, niveau score minimal, règles d'éligibilité (`config`).
- **Parcours** : simulation transparente (frais, total, échéance) → `submit_credit_application` (score + limites + KYC + idempotence) → `review_credit_application` (agent `loans.review` → responsable `loans.approve`, séparation des tâches) → `client_accept_loan` (acceptation explicite) → `sandbox_disburse_loan` (`loans.disburse`, journal 4 lignes) → `sandbox_repay_loan` (total/partiel, reçu `RECU-SANDBOX-*`, journal) → `core_accrue_penalty` (pénalité configurable, journal `4100`, jamais sans base légale validée).
- **Échéancier** : génération d'échéances selon `term_days` (`loan_schedules`), statuts `OVERDUE`/`DEFAULTED` calculés par RPC de revue (`core_refresh_loan_status`), aucune activation automatique de crédit réel.
- **UI** : `/apply` (catégories + devis), `/loans` (statuts, reçus, remboursement sandbox), `/history`.

## 4. Module 2 — KREDO BUSINESS
- **Entités** : `companies` (raison sociale, numéro d'enregistrement, NIF, secteur, adresse, siège, statut, `owner_user_id`, `created_by`), `company_establishments` (multi-établissements), `company_members` (`role in ('owner','manager','accountant','authorized_employee')`, permissions distinctes), `company_kyc` (documents, bénéficiaire effectif, revue staff `kyc.review`), `company_financials` (chiffre d'affaires déclaré, charges, ancienneté, capacité — champs vérifiés par agent).
- **Séparation** : `company_id` sur `credit_applications`, `loans`, `wallets`, `wallet_transactions`, `disputes`, `audit_logs`, `credit_scores`. Un compte personnel reste personnel ; un utilisateur peut être propriétaire/gestionnaire de plusieurs entreprises. RLS : un membre ne voit que les entreprises dont il est membre ; `is_staff` voit tout.
- **Produits (5, `product_type='commercial'`)** : `BUSINESS_STOCK` (stock), `BUSINESS_WORKING_CAPITAL` (fonds de roulement), `BUSINESS_EQUIPMENT` (équipement), `BUSINESS_DEVELOPMENT` (développement), `BUSINESS_SEASONAL` (saisonnier), avec paramètres et éligibilité dédiés ;analytic scoring via `core_recompute_score(p_user_id, p_company_id, p_amount)` intégrant l'historique commercial et les finances vérifiées.
- **UI** : `/business` (liste des entreprises + création), `/business/[id]` (dossier, membres, KYC, finances, financements, échéances, tableau de bord), `/admin/companies`.

## 5. Module 3 — KREDO TELECOM
- **Catalogue** : `telecom_offers` (`provider_id`, `code`, `offer_type in ('airtime','data_bundle','mixed')`, `amount_htg`, `minutes`, `data_mb`, `validity_days`, `is_active`, `is_sandbox`).
- **Adaptateurs** : `src/lib/core/adapters.ts` regroupe `TelecomProviderInterface` (`SandboxTelecomProvider`, placeholders `DigicelProvider`, `NatcomProvider`) et `PaymentProviderInterface`. **Aucun endpoint ni identifiant inventé** ; un opérateur réel est refusé tant que `is_active=false` ou `feature_flags.telecom_real=false`.
- **Parcours** : `core_telecom_order` vérifie offre active, numéro `+509`, opérateur détecté (cohérence), éligibilité/score/limites, idempotence, tarifs frais, **écrit un journal équilibré** (`1200`/`2100` débit, `1000` crédit, `4000` frais), crée `wallet_transactions`, `telecom_transactions` avec `delivery_status='accepted_sandbox'` et `status='pending'` (jamais « delivered » sans API officielle), `audit_logs`, `notifications`. En cas d'erreur adaptateur : `status='failed'`, `failure_reason`, journal de compensation ou annulation, sans prétendre une recharge réelle.
- **Remboursement / annulation** : `core_telecom_reverse` (journal d'inversion, jamais `UPDATE`/`DELETE` du journal initial).
- **UI** : `/telecom` (offres, statut « Sandbox uniquement », historique) ; `/admin/telecom`.

## 6. Module 4 — KREDO WALLET
- **Trois distinctions explicites** (affichées dans l'UI) :
  1. **Portefeuille de suivi comptable** : solde dérivé du ledger/compte `2100`, utilisé pour la traçabilité interne (opérationnel).
  2. **Portefeuille de crédits** : encours emprunté / remboursé / disponible (microcrédit + business + telecom financé).
  3. **Fonds réellement détenus** : **0 HTG** tant que `wallet_custody=false` et qu'aucun prestataire agréé n'est contracté.
- **Structure** : `wallets` étendu (`wallet_type`, `company_id`, `ledger_account_id`, `display_currency`), `wallet_transactions` étendu (`journal_id`, `idempotency_key`, `balance_after`, `fee_amount`, `scope`), réservation (`pending_balance`) via `core_wallet_hold` / `core_wallet_release`, rapprochement `core_wallet_reconcile` comparant soldes miroirs et somme `ledger_entries` du compte `2100`.
- **Adaptateurs de paiement** : `MonCashAdapter`, `NatCashAdapter`, `BankTransferAdapter` restent **inactifs** (`payment_providers.is_active=false`) ; signature webhook HMAC vérifiée (`core_verify_webhook_signature`) avant tout traitement futur.
- **Export** : `/api/core/wallet/statement` (JSON + CSV) réunissant décaissements, remboursements, telecom, frais, références et reçus.
- **UI** : `/wallet` (vue unifiée + distinction des 3 soldes + export).

## 7. Module 5 — KREDO SCORE
- **5 niveaux configurables** : table `score_levels` (`level 1..5`, `min_score`, `max_score`, `max_amount_htg`, libellés FR/HT/EN) ; `system_settings.score_model` stocke poids/seuils versionnés (`model_version`) ; `credit_limits.level` mis à jour par `core_recompute_score` selon le niveau atteint (jamais par le client).
- **Facteurs admissibles (non discriminatoires)** : historique et régularité des remboursements, retards, crédits clôturés, niveau KYC, ancienneté du compte, activité commerciale vérifiée (business), endettement existant, capacité déclarée/vérifiée, signalements de risque vérifiés. **Aucune donnée sensible ni critère discriminatoire** ; score **ne jamais seul critère d'approbation** (revue humaine obligatoire).
- **Explicabilité & traçabilité** : chaque calcul insère `credit_scores` avec `reasons[]` (FR/HT/EN), `factors` (points par facteur), `model_version`, `calculated_by`, `application_id`, `company_id`, `score_delta`. `core_recompute_score` est appelé sur événements vérifiés (décaissement, remboursement, retard, KYC approuvé, revue KYC entreprise).
- **Révision humaine** : `score_review_requests` (motif, pièces justificatives, statut, reviewer `scores.review`, décision, réponse, notification, audit) ; `/score` affiche score, niveau, facteurs, historique et bouton de demande de révision ; `/admin/scores` permet la revue.

## 8. Interconnexion (scénarios A/B/C)
| Scénario | Flux via KREDO CORE |
|---|---|
| A — Client personnel | inscription → KYC `submitted` → revue staff `approved` → `core_recompute_score` → `/apply` → `submit_credit_application` (score + limites) → revue humaine → acceptation → `sandbox_disburse_loan` (**journal + wallet**) → `sandbox_repay_loan` (**journal + wallet + reçu**) → `core_recompute_score` |
| B — Commerçant | création `companies` + `company_members` + `company_kyc` + `company_financials` → revue staff → `core_recompute_score(company_id)` → demande `BUSINESS_*` → analyse + décision responsable → journal + wallet entreprise → remboursements → historique |
| C — Crédit téléphonique | `telecom_offers` → `core_telecom_order` (éligibilité score/limites + adaptateur sandbox + idempotence) → **journal + wallet** → `core_recompute_score` sur événement admissible → `/telecom` & `/wallet` |

## 9. Sécurité, conformité et statuts
- **RLS** sur toute table ; révocation des écritures client sensibles ; `FORCE ROW LEVEL SECURITY` sur les tables critiques ; `SECURITY DEFINER SET search_path = public` avec contrôle `auth.uid()` en premier.
- **Rôles** : existants `admin`, `credit_agent`, `finance_manager`, `client`, `partner` + permissions fines étendues (`companies.*`, `scores.*`, `telecom.*`, `wallet.*`, `disputes.*`, `modules.manage`, `fees.manage`, `mfa.enforce`) ; rôles métier entreprise distincts (`owner`, `manager`, `accountant`, `authorized_employee`) dans `company_members` avec portée `company_id`.
- **MFA admin** : flux Supabase MFA (enroll/challenge/verify) + flag `require_admin_mfa` (désactivé en sandbox pour préserver les 27 tests, activable avant production).
- **Rate limiting distribué** : `rate_limit_counters` + RPC atomique `core_check_rate_limit` ; `assertSameOrigin` sur toutes les mutations ; secrets exclusivement serveur (`SUPABASE_SERVICE_ROLE_KEY`), jamais dans le frontend ni Git.
- **Conformité Haïti** : KREDO n'est **pas** une banque, institution de microfinance agréée ni établissement de paiement ; aucun décaissement réel, connexion à un opérateur, dépôt, transfert de fonds réels ou crédit réel sans agrément, contrat et audit préalables. Aucun module P2P.
