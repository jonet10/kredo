# Rapport des tests — KREDO MVP

Exécution : `npm test` (Node.js test runner, `--experimental-strip-types`), `npm run lint`, `npm run build`.

## Tests automatisés (15/15 réussis)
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

## Vérifications complémentaires
- `npm run lint` : 0 erreur
- `npm run build` : compilation et typage réussis, routes générées

## Scénarios à exécuter sur Supabase (prochaine phase)
- Isolation RLS entre utilisateurs (deux comptes clients)
- Tentative d'accès non autorisé à `/admin` et aux écritures comptables
- Vérification de l'unicité `idempotency_key` sous concurrence
- Atomicité d'un décaissement + journal + mise à jour `loans` dans une transaction
- Rapprochement d'un paiement avec référence externe
- Tests de charge sur `/api/loans/applications`
