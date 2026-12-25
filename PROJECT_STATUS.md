# PROJECT_STATUS — KREDO (MVP)

Date: 2026-12-25  
Statut global: **MVP fonctionnel en mode démonstration / sandbox** (prêt pour intégration Supabase et validation réglementaire).

## Audit initial
- Dossier initial: vide (aucun dépôt Git, aucun code existant).
- Outils disponibles: Node.js v24.15.0, npm 11.12.1, Supabase CLI 2.101.0.
- Décision: Next.js 16 (App Router, TypeScript, Tailwind) + Supabase/PostgreSQL avec migrations versionnées + logique financière côté serveur.
- Remarque: le dossier racine `Kredo` contient une majuscule interdite par npm; le projet a été initialisé dans `kredo-platform/`.

## Modules terminés (MVP)
| Module | Détails |
|---|---|
| Fondations Next.js / PWA | App Router, TypeScript strict, Tailwind, manifest + icônes, layout responsive |
| Landing page & parcours auth | `/`, `/login`, `/register` (Supabase Auth prêt; démo sans clés) |
| Schéma PostgreSQL | 30 tables, UUID, FK, index, contraintes, 5 migrations versionnées |
| RLS & RBAC | RLS activée sur toutes les tables; 5 rôles et permissions granulaires |
| Comptabilité double-entry | `ledger_accounts/journals/entries`, immutabilité par trigger, RPC équilibre + idempotence |
| Machine à états prêt | 14 statuts, transitions contrôlées (TS + RPC SQL + audit) |
| Moteur de scoring | Règles explicables, 5 niveaux/limites, surendettement, fraude, révision humaine |
| Microcrédit d'urgence | `/apply` (devis, conditions, acceptation explicite), `/loans`, `/history` |
| Portefeuille (suivi) | `/wallet` — solde disponible = 0 sans fonds réels; pas de garde de fonds |
| Remboursements | UI simulation totale/partielle + reçu; API réelle désactivée (403) sans confirmation fournisseur |
| Back-office | `/admin`, `/admin/users`, `/admin/finance`, export CSV `/api/reports/export` |
| Crédit téléphonique | `/telecom` + `TelecomProviderInterface`, `SandboxTelecomProvider`, placeholders Digicel/Natcom |
| Notifications / Assistance | `/notifications`, `/support` (in-app/démo, sans données sensibles) |
| Adaptateurs paiement | `PaymentProviderInterface`, `SandboxPaymentProvider`, placeholders MonCash/NatCash |
| Tests & qualité | 15 tests automatisés, lint 0 erreur, build de production réussi, smoke test HTTP |

## Modules en cours / non finalisés
- Persistance serveur complète des demandes et remboursements via Supabase (schéma et RPC prêts; UI fonctionne en démo locale et l'API `/api/loans/applications` calcule en sandbox sans écriture DB).
- MFA administrateur, rate limiting distribué, storage KYC, notifications email/SMS réelles.
- PWA installable complète (icônes PNG + service worker) et préparation Flutter Android.
- Module microcrédit commercial (désactivé pour MVP).

## Modules bloqués (autorisations / contrats externes)
- MonCash, NatCash, Digicel Haïti, Natcom Haïti, virements bancaires, portefeuille réglementé, KYC externe, SMS/WhatsApp Business, marketplace de financement.
- Détails dans `docs/BLOCKED_INTEGRATIONS.md`.

## Tests réussis
- `npm test`: **15/15 réussis** (`tests/domain.test.ts`) — scoring, approbation/refus, tarification 1500+250=1750, machine à états, équilibre grand livre, remboursement total/partiel, idempotence, RBAC, sandbox télécom/paiement.
- `npm run lint`: 0 erreur.
- `npm run typecheck` / `npm run build`: réussis.
- Smoke test HTTP sur les 15 pages et `/api/loans/applications` (200), `/api/reports/export` (200).

## Tests échoués
- Aucun à ce jour (les tests RLS/concurrence sur instance Supabase réelle restent à exécuter après configuration du projet).

## Risques identifiés
- Risque réglementaire: aucune activité réelle ne doit être activée sans agréments et partenariats.
- Risque de surendettement: mitigé par scoring explicable + limites par niveau + expositions; à calibrer avec données réelles.
- Risque d'intégrité financière: mitigé par entiers HTG, grand livre immuable, RPC équilibré, idempotence.
- Risque de synchronisation UI/DB: mode démo local non persisté entre sessions; à brancher sur Supabase avant exploitation.

## Prochaines étapes
1. Configurer un projet Supabase (dev/staging), appliquer les migrations et activer l'authentification réelle.
2. Brancher les Route Handlers sur les tables/RPC Supabase avec JWT + RBAC + idempotence transactionnelle.
3. Implémenter KYC Storage, MFA admin, rate limiting et notifications sécurisées.
4. Exécuter les tests d'intégration RLS, concurrence et rapprochement sur Supabase.
5. Obtenir autorisations/contrats officiels avant d'activer tout feature flag réel.
