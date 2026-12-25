# Architecture Technique — KREDO

## 1. Contexte
KREDO est une plateforme FinTech de microcrédit et services financiers pour Haïti (HTG). MVP prioritaire: **microcrédit d'urgence** en mode sandbox/démonstration, avec base prête pour production après autorisations.

## 2. Principes
- **Sécurité d'abord**: RLS, RBAC, opérations financières côté serveur, audit.
- **Intégrité financière**: grand livre en partie double, montants entiers (HTG), transactions atomiques, idempotence.
- **Séparation des pouvoirs**: client / agent crédit / gestionnaire financier / admin / partenaire.
- **Pas de faux réel**: aucune intégration réelle sans contrat/API officielle; sandbox explicite.
- **Configurable**: produits, frais, limites, feature flags en base.
- **Évolutif**: adaptateurs paiements/télécom, multi-devise prêt (HTG maintenant).

## 3. Stack
- **Frontend**: Next.js 16 (App Router), React, TypeScript, Tailwind CSS, PWA.
- **Backend**: Route Handlers Next.js (server-side) + Supabase (PostgreSQL, Auth, Storage, RLS). Edge Functions possibles pour traitements asynchrones.
- **DB**: PostgreSQL (Supabase) avec migrations SQL versionnées.
- **Auth**: Supabase Auth (email/mot de passe). MFA admin (prévu; activable quand Supabase project configuré).
- **Déploiement**: Vercel (front) + Supabase (DB/Auth/Storage). Environnements dev/staging/prod.

## 4. Architecture logique
```
[Client PWA / Admin Web]
        |
        | HTTPS (JWT Supabase / session)
        v
[Next.js App]
  - UI (App Router)
  - Server Actions / Route Handlers (logique sensible)
  - Adaptateurs (PaymentProvider, TelecomProvider)
        |
        +--> [Supabase Auth]
        +--> [PostgreSQL + RLS + RPC/SQL functions]
        +--> [Supabase Storage (documents KYC)]
        +--> [Fournisseurs sandbox/réels via adaptateurs]
```

## 5. Modules
- **Identity & Access**: profils, rôles, permissions, KYC.
- **Credit Engine**: produits, demandes, scoring, décision, machine à états prêt.
- **Loan Servicing**: échéanciers, décaissements, remboursements, retards.
- **Ledger**: comptes, journaux, écritures double-entry (immutables).
- **Wallet (suivi)**: portefeuille interne de suivi comptable (pas de garde de fonds sans autorisation).
- **Payments**: transactions, idempotence, rapprochement, adaptateurs MonCash/NatCash (sandbox).
- **Telecom**: avances crédit/forfait via adaptateurs Digicel/Natcom (sandbox).
- **Admin/Back-office**: gestion dossiers, utilisateurs, finance, rapports, audit.
- **Notifications**: in-app (MVP), hooks email/SMS/WhatsApp.
- **Risk & Audit**: risk_events, audit_logs, explications décisions.

## 6. Modèle de données (résumé)
Tables principales: `profiles`, `user_roles`, `permissions`, `role_permissions`, `user_role_assignments`, `identity_verifications`, `credit_products`, `credit_applications`, `loans`, `loan_schedules`, `loan_payments`, `disbursements`, `credit_scores`, `credit_limits`, `wallets`, `wallet_transactions`, `ledger_accounts`, `ledger_journals`, `ledger_entries`, `payment_providers`, `payment_transactions`, `telecom_providers`, `telecom_transactions`, `partners`, `notifications`, `support_tickets`, `risk_events`, `audit_logs`, `system_settings`.

Règles clés:
- Montants en **entiers** (HTG, pas de float).
- `ledger_entries` immuables (pas d'UPDATE/DELETE; corrections par contrepassation).
- Contrainte d'équilibre journal: somme débit = somme crédit.
- Statuts prêt contrôlés par machine à états.
- `payment_transactions.idempotency_key` unique.

## 7. Machine à états (prêt)
`DRAFT -> SUBMITTED -> UNDER_REVIEW -> APPROVED|REJECTED -> ACCEPTED -> DISBURSEMENT_PENDING -> DISBURSED -> ACTIVE -> PARTIALLY_REPAID|OVERDUE -> REPAID|DEFAULTED` (+ `CANCELLED` depuis états autorisés). Transitions validées côté serveur/DB.

## 8. Scoring (MVP, transparent)
Score basé sur règles explicables (0-100): identité vérifiée, ancienneté compte, historique prêts/remboursements, retards, exposition actuelle, nombre demandes récentes, signaux de fraude. Sortie: score, niveau, limite, décision recommandée (`APPROVE`/`REVIEW`/`REJECT`), raisons. Aucune donnée intrusive (pas de contacts/messages). Révision humaine pour cas sensibles.

## 9. Sécurité
- RLS sur toutes les tables; politiques par propriétaire/rôle.
- RBAC granulaire (permissions par action/ressource).
- Secrets serveur uniquement (`SUPABASE_SERVICE_ROLE_KEY` jamais côté client).
- Validation serveur (zod) + contraintes DB.
- Audit logs pour actions sensibles/admin.
- Rate limiting (middleware/API gateway) et protection anti-abus.
- Feature flags: `disbursements_real`, `repayments_real`, `wallet_custody`, `marketplace`, `telecom_real` = OFF par défaut.

## 10. Modes d'exécution
- **Demo/Sandbox (défaut)**: fonctionne sans clés externes; données de démonstration clairement identifiées; décaissements/paiements/recharges simulés.
- **Intégré (futur)**: Supabase projet configuré + fournisseurs autorisés + feature flags activés après validation.

## 11. Observabilité & qualité
- Journalisation structurée, audit trail, erreurs traçables.
- Tests: unitaires (scoring, états, ledger), intégration (flux crédit), e2e (parcours critique).
- CI: lint + typecheck + tests.
