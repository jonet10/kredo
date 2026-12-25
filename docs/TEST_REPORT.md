# Rapport des tests — KREDO MVP (Supabase connecté)

Exécution : `npm test`, `npm run test:e2e`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Tests unitaires (15/15 réussis)
Fichier : `tests/domain.test.ts`
1. Validation KYC lors de l'inscription / éligibilité
2. Approbation profil conforme
3. Refus / révision fraude et surendettement
4. Tarification 1 500 + 250 = 1 750 HTG et demande
5. Machine à états des prêts (transitions autorisées/interdites)
6. Équilibre du grand livre au décaissement sandbox
7. Remboursement total + clôture + équilibre
8. Remboursement partiel + équilibre
9. Plafonnement du remboursement au solde dû
10. Rejet des montants invalides
11. Protection double paiement (clé d'idempotence unique en base)
12. Transaction échouée ne marque jamais un paiement réussi
13. Contrôle RBAC (accès non autorisé refusé)
14. Adaptateur télécom sandbox sans fausse recharge réelle
15. Adaptateurs de paiement sandbox uniquement

## Tests E2E sur instance Supabase réelle (12/12 réussis)
Fichier : `scripts/e2e-live.mjs` (`npm run test:e2e`, contre `http://127.0.0.1:3102` lors de la validation; `KREDO_E2E_BASE_URL` configurable). Prérequis: `npm run dev`, `node scripts/seed-users.mjs`, comptes de test sandbox.

1. Accès anonyme bloqué (401 `/api/me`, 401 `/api/reports/export`)
2. Profil, KYC, rôle et limite chargés depuis Supabase
3. RBAC: client bloqué sur `/api/admin/*` et export CSV (403)
4. Demande 1 500 + 250 = 1 750 HTG persistée + idempotence
5. Isolation RLS entre deux clients (`/api/loans/applications`, `/api/loans`)
6. Refus explicable pour KYC non approuvé (règles serveur)
7. Approbation humaine par `credit_agent`; séparation des tâches (`agent` ne décaisse pas, `finance_manager` n'approuve pas)
8. Acceptation explicite du client enregistrée
9. Décaissement sandbox par `finance_manager` + journal équilibré + idempotence
10. Remboursement partiel puis total; double paiement **concurrent** et surpaiement bloqués
11. Grand livre équilibré (3 500 HTG débit = crédit) + export CSV staff
12. Soumission KYC, ticket support et simulation télécom persistés sans fonds réels

## Vérifications complémentaires
- `npm run lint`: 0 erreur, 0 avertissement.
- `npm run typecheck` / `npm run build`: 34 routes générées sans erreur.
- Smoke test HTTP: 15 pages + `/manifest.json` = 200.
- Contraintes DB vérifiées: 29 tables avec RLS; `_insert_balanced_journal(jsonb)` révoqué de `anon`/`authenticated`/`public` (un client ne peut pas forger une écriture comptable).

## À ajouter avant production
- Tests de charge sur `/api/loans/applications` et `/api/auth/login`.
- Renouvellement automatique des sessions / expiration MFA admin.
- Tests de réconciliation avec un vrai fournisseur agréé (actuellement bloqué).
