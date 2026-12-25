# Documentation API — KREDO (MVP connecté à Supabase)

Toutes les opérations financières sensibles sont exécutées côté serveur avec JWT Supabase, RBAC, validation Zod, idempotence et transactions PostgreSQL (`security definer` RPCs). Aucun secret n'est exposé au navigateur.

## Authentification & session
| Endpoint | Description |
|---|---|
| `POST /api/auth/register` | Inscription (`fullName`, `email`, `phone`, `language`, `password`). Le trigger `handle_new_user()` crée profil, rôle `client`, `credit_limits` niveau 1 (500 HTG) et `wallets`. Rate limit 5/min/IP. |
| `POST /api/auth/login` | Connexion Supabase Auth (`email`, `password`), cookie de session `sb-*`. Rate limit 30/min/IP. |
| `POST /api/auth/logout` | Déconnexion et suppression du cookie. |
| `GET /api/me` | Profil, rôles, permissions, limite de crédit, portefeuille et statut KYC du JWT courant (401 si anonyme). |

## Crédit & remboursements (sandbox)
### `POST /api/loans/applications`
Corps: `{ productCode, amount (entier HTG), termDays, purpose?, idempotencyKey (>=8), acceptedTerms: true }`.
Appelle `public.submit_credit_application` : scoring calculé **côté base** (`compute_credit_score`), vérification KYC/limite/surendettement, tarification et persistance atomique. Retourne `{ application_id, status, fee_amount, total_repayable, score, idempotent, sandbox: true, notice }`. Rate limit 10/min/IP.

### `GET /api/loans/applications` / `GET /api/loans`
Historique des demandes / prêts (échéancier et reçus inclus). Filtrage RLS au-delà du `user_id` : un client ne voit que ses propres lignes; le staff voit tout.

### `POST /api/admin/applications`
Staff avec `loans.approve` uniquement (`GET` nécessite `is_staff`): `{ applicationId, decision: "APPROVE"|"REJECT", reason }` → `review_credit_application` (décision humaine, création du prêt si approbation, audit).

### `POST /api/loans/accept`
Client: `{ loanId, accepted: true }` → `client_accept_loan` (acceptation explicite des conditions, passage à `ACCEPTED`).

### `POST /api/admin/disburse`
Staff avec `loans.disburse` uniquement (séparation des tâches: un `credit_agent` ne peut pas décaisser): `{ loanId, idempotencyKey }` → `sandbox_disburse_loan` (décaissement simulé + journal équilibré + mise à jour atomique). Aucun fonds réel.

### `POST /api/loans/repay`
Client: `{ loanId, amount (entier HTG), idempotencyKey, reconciliationReference }` → `sandbox_repay_loan` (paiement simulé rapproché, journal équilibré, reçu unique, plafonnement au solde, protection double paiement). `FEATURE_REPAYMENTS_REAL=false` : ne marque jamais un paiement réel réussi sans confirmation fournisseur. Rate limit 10/min/IP.

## Administration & modules annexes
| Endpoint | Permission | Description |
|---|---|---|
| `GET /api/admin/overview` | `reports.read` | Statistiques, demandes, prêts, journaux, écritures, audit et risques |
| `GET /api/admin/applications` | `is_staff` | Liste des demandes avec profils et produits |
| `GET /api/admin/users` | `users.read` | Profils, KYC, limites, rôles |
| `GET /api/reports/export` | `ledger.read` | Export CSV du grand livre réel (`text/csv`) |
| `POST/GET /api/kyc` | client / staff | Soumission et consultation des dossiers KYC (révision humaine, sans vérification externe) |
| `POST /api/support` | authentifié | Création d'un ticket support persisté |
| `POST /api/telecom/sandbox` | authentifié | Simulation enregistrée (`telecom_transactions`, `delivered: false`), aucune recharge réelle |

## RPC PostgreSQL (Supabase)
- `public.compute_credit_score(uuid, integer, integer)` : score explicable calculé depuis la DB.
- `public.submit_credit_application(text, integer, integer, text, text)` : demande + scoring + tarification atomiques.
- `public.review_credit_application(uuid, text, text)` : décision humaine et création du prêt.
- `public.client_accept_loan(uuid, boolean)` : acceptation explicite.
- `public.sandbox_disburse_loan(uuid, text)` : décaissement sandbox + journal équilibré.
- `public.sandbox_repay_loan(uuid, integer, text, text)` : remboursement sandbox rapproché + journal équilibré.
- `public.post_ledger_journal(jsonb)` : poste un journal en partie double (réservé au staff).
- `public.transition_loan_status(uuid, loan_status, text)` : machine à états contrôlée + audit.
- `public.assert_journal_balanced(uuid)` : vérifie débit = crédit.
- `public.handle_new_user()` : initialise profil, rôle, limite et portefeuille à l'inscription.

## Format des montants
Tous les montants sont des **entiers HTG** (aucune virgule flottante). La multi-devise sera ajoutée via `currency` + tables de change dédiées.

## Adaptateurs
- `TelecomProviderInterface` : `SandboxTelecomProvider`, placeholders Digicel/Natcom (sans endpoints inventés).
- `PaymentProviderInterface` : `SandboxPaymentProvider`, placeholders MonCash/NatCash.
