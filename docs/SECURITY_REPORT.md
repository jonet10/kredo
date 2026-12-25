# Rapport de sécurité — KREDO MVP (mode démonstration)

## État
Application **non agréée**, exécutée par défaut en mode **démonstration/sandbox**. Aucun fonds réel n'est déplacé, aucune intégration opérateur réelle n'est active.

## Contrôles implémentés
- **RLS** activée sur toutes les tables métier (`supabase/migrations/20261225004214_rls_policies.sql`).
- **RBAC** : 5 rôles (client, admin, credit_agent, finance_manager, partner), permissions granulaires et fonctions `has_role`, `is_admin`, `is_staff`.
- **Secrets** : clé `SUPABASE_SERVICE_ROLE_KEY` uniquement côté serveur; `.env.example` sans secret.
- **Opérations financières côté serveur** : calculs, scoring et écritures dans `src/lib/domain` et Route Handlers; UI ne prend aucune décision de paiement réel.
- **Intégrité comptable** : contrainte sur `ledger_entries` (débit ou crédit exclusif), triggers d'immutabilité, RPC `post_ledger_journal` vérifiant équilibre + idempotence.
- **Machine à états** : transitions contrôlées dans `src/lib/domain/loan.ts` et RPC `transition_loan_status`.
- **Idempotence** : colonnes `idempotency_key` uniques sur `disbursements`, `loan_payments`, `payment_transactions`, `telecom_transactions`, `ledger_journals`.
- **Audit** : `audit_logs` pour transitions et actions sensibles; `risk_events` pour signaux de risque.
- **Protection anti-surendettement** : scoring explicable avec capacité de remboursement, exposition, demandes récentes, fraude et limites par niveau.
- **Feature flags** : `disbursements_real`, `repayments_real`, `wallet_custody`, `marketplace`, `telecom_real`, `kyc_provider_real` = `false`.

## Contrôles à renforcer avant production
- Activer **MFA** pour les administrateurs (Supabase Auth) et politique de mots de passe.
- Ajouter **rate limiting** distribué (edge/Vercel WAF + quotas par utilisateur/IP sur endpoints sensibles).
- Chiffrement / tokenisation des documents KYC et politique de rétention conforme.
- Revue de sécurité indépendante, pentest, sauvegardes automatisées PITR et monitoring d'erreurs.
- Validation juridique (agrément prêt, KYC/AML, protection des données, paiement/télécom) avant toute activation des flags réels.
- Vérifier la séparation des tâches (approbation ≠ décaissement) dans les politiques RLS/RPC par rôle spécifique.

## Interdictions respectées
- Aucune clé secrète dans le frontend.
- Aucune fausse confirmation de recharge ou de paiement réel.
- Aucun endpoint/identifiant API opérateur inventé.
- Aucun dépôt de fonds clients ni conservation de fonds sans autorisation.
