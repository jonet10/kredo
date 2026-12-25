# Documentation API — KREDO (MVP)

Toutes les opérations financières sensibles doivent être exécutées côté serveur avec authentification, RBAC, validation et idempotence.

## `POST /api/loans/applications`
Simule l'analyse d'une demande et le calcul du coût (sandbox uniquement).

Corps (JSON) :
```json
{
  "productCode": "EMERGENCY_7D",
  "amount": 1500,
  "termDays": 7,
  "purpose": "Transport",
  "idempotencyKey": "app-12345678",
  "scoring": {
    "kycVerified": true,
    "accountAgeDays": 120,
    "previousLoans": 2,
    "repaidLoans": 2,
    "latePayments": 0,
    "defaults": 0,
    "currentOutstanding": 0,
    "monthlyIncome": 9000,
    "recentApplications30d": 0,
    "fraudSignals": 0
  }
}
```
Réponse 200 : `{ quote, decision, sandbox: true, notice }`. Erreur 400 si validation échouée.

> En production: vérifier le JWT Supabase, le rôle `client`, la limite de crédit en base, l'unicité de `idempotencyKey`, et enregistrer `credit_applications` + `credit_scores` + `audit_logs` dans une transaction.

## `POST /api/loans/repay`
Actuellement **désactivé (403)** en mode démonstration. En production: exiger confirmation fiable du fournisseur ou rapprochement vérifié, clé d'idempotence unique, et poster un journal équilibré via `public.post_ledger_journal`.

## `GET /api/reports/export`
Export CSV de démonstration du grand livre (`text/csv`). En production: restreindre aux rôles `admin` / `finance_manager` et filtrer selon les permissions.

## RPC PostgreSQL (Supabase)
- `public.post_ledger_journal(jsonb)` : poste un journal en partie double, vérifie l'équilibre et l'idempotence. Réservé au staff (`is_staff`).
- `public.transition_loan_status(uuid, loan_status, text)` : applique la machine à états contrôlée et écrit un `audit_log`. Réservé au staff.
- `public.assert_journal_balanced(uuid)` : vérifie débit = crédit.

## Format des montants
Tous les montants sont des **entiers HTG** (aucune virgule flottante). La multi-devise sera ajoutée via `currency` + tables de change dédiées.

##Adaptateurs
- `TelecomProviderInterface` : `SandboxTelecomProvider`, `DigicelProvider`, `NatcomProvider` (placeholders sandbox, sans endpoints inventés).
- `PaymentProviderInterface` : `SandboxPaymentProvider`, `MonCashAdapter`, `NatCashAdapter` (placeholders sandbox).
