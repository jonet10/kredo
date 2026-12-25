# PROJECT_STATUS — KREDO (MVP connecté à Supabase)

Date: 2026-12-25  
Statut global: **MVP fonctionnel connecté à un projet Supabase réel (`kredo-haiti`), en mode SANDBOX** — données persistées, aucun fonds réel déplacé.

## Audit initial
- Dossier initial: vide (aucun dépôt Git, aucun code existant).
- Outils disponibles: Node.js v24.15.0, npm 11.12.1, Supabase CLI 2.101.0.
- Décision: Next.js 16 (App Router, TypeScript, Tailwind) + Supabase/PostgreSQL avec migrations versionnées + logique financière côté serveur.
- Remarque: le dossier racine `Kredo` contient une majuscule interdite par npm; le projet a été initialisé dans `kredo-platform/`.

## Instance Supabase active
- Projet: `kredo-haiti` (`rrichrqyaedhlyrnsljx`), URL `https://rrichrqyaedhlyrnsljx.supabase.co`, état `Healthy`, compute NANO.
- 6 migrations appliquées via Supabase Management API (`commit;` explicite requis): schéma (29 tables), grand livre/télécom/notifications/risques, RLS, seed, RPC financières, grants & RPC de demande/décision/acceptation/décaissement/remboursement.
- 29/29 tables avec RLS activée; 5 rôles, 15 permissions, 3 produits de crédit demo, 4 fournisseurs de paiement, 3 opérateurs télécom, 9 comptes du grand livre, 3 paramètres système.
- Comptes de test sandbox créés via `scripts/seed-users.mjs`: `admin@kredo.ht`, `agent@kredo.ht`, `finance@kredo.ht`, `client@kredo.ht` (KYC approuvé, niveau 3 / 1 500 HTG), `client2@kredo.ht` (sans KYC). Mot de passe par défaut `KredoTest!2026` (`KREDO_TEST_PASSWORD` pour l'override). **À supprimer avant toute mise en production.**
- `.env.local` (gitignored) contient URL, clé publishable/anon, clé service_role, `DATABASE_URL` et feature flags tous `false`, `NEXT_PUBLIC_DEMO_MODE=false`.

## Modules terminés (MVP connecté)
| Module | Détails |
|---|---|
| Fondations Next.js / PWA | App Router, TypeScript strict, Tailwind, manifest + icônes, layout responsive |
| Auth réelle | `POST /api/auth/register|login|logout`, `GET /api/me`; trigger `handle_new_user()` (profil, rôle client, limite niveau 1, portefeuille); rate limiting par IP |
| Schéma PostgreSQL | 29 tables, UUID, FK, index, contraintes, 6 migrations versionnées |
| RLS & RBAC | RLS sur toutes les tables; 5 rôles et 15 permissions granulaires; gardes serveur JWT + rôle |
| Comptabilité double-entry | `ledger_accounts/journals/entries`, immutabilité par trigger, RPC équilibrée + idempotence |
| Machine à états prêt | 14 statuts, transitions contrôlées (TS + RPC SQL + audit) |
| Scoring serveur | `public.compute_credit_score` depuis l'état DB uniquement, règles explicables, 5 niveaux, surendettement, révision humaine |
| Microcrédit d'urgence | `/apply` → `submit_credit_application`, `/loans`, `/history`, acceptation explicite via `client_accept_loan` |
| Décision & décaissement | `POST /api/admin/applications` (`review_credit_application`), `POST /api/admin/disburse` (`sandbox_disburse_loan`) avec séparation des tâches |
| Remboursements sandbox | `POST /api/loans/repay` (`sandbox_repay_loan`) : total/partiel, reçus, rapprochement, idempotence, journal équilibré; aucun fonds réel |
| Portefeuille (suivi) | `/wallet` — solde interne, mouvements, fonds réellement disponibles = 0; pas de garde de fonds |
| Back-office | `/admin`, `/admin/users`, `/admin/finance`, export CSV `/api/reports/export` restreint au staff |
| Crédit téléphonique | `/telecom` + `POST /api/telecom/sandbox`, `TelecomProviderInterface`, placeholders Digicel/Natcom |
| Notifications / Assistance | `/notifications`, `/support` + `POST /api/support` persisté, sans données sensibles |
| Adaptateurs paiement | `PaymentProviderInterface`, `SandboxPaymentProvider`, placeholders MonCash/NatCash |

## Modules en cours / non finalisés
- MFA administrateur, rate limiting distribué, upload/revue KYC via Supabase Storage, notifications email/SMS réelles.
- PWA installable complète (icônes PNG + service worker) et préparation Flutter Android.
- Module microcrédit commercial (désactivé pour MVP).

## Modules bloqués (autorisations / contrats externes)
- MonCash, NatCash, Digicel Haïti, Natcom Haïti, virements bancaires, portefeuille réglementé, KYC externe, SMS/WhatsApp Business, marketplace de financement.
- Détails dans `docs/BLOCKED_INTEGRATIONS.md`.

## Tests réussis
- `npm test`: **15/15 réussis** (`tests/domain.test.ts`) — scoring, approbation/refus, tarification 1500+250=1750, machine à états, équilibre grand livre, remboursement total/partiel, idempotence, RBAC, sandbox télécom/paiement.
- `npm run test:e2e`: **12/12 vérifications réussies** (`scripts/e2e-live.mjs`) contre le serveur Next.js + Supabase réel : 401 anonyme, RBAC 403, scoring serveur, idempotence simple et concurrente, isolation RLS entre deux clients, refus explicable KYC, séparation des tâches agent/finance, acceptation client, décaissement sandbox + journal, remboursement partiel/total + double paiement + surpaiement, grand livre équilibré, export CSV staff, KYC/support/télécom sandbox.
- `npm run lint`, `npm run typecheck`, `npm run build`: 0 erreur.
- Smoke test HTTP: 15 pages + manifest = 200.

## Tests échoués
- Aucun à ce jour.

## Risques identifiés
- Risque réglementaire: aucune activité réelle ne doit être activée sans agréments et partenariats; comptes de test à purger avant production.
- Risque de surendettement: mitigé par scoring explicable + limites par niveau + expositions; à calibrer avec données réelles.
- Risque d'intégrité financière: mitigé par entiers HTG, grand livre immuable, RPC équilibrée, idempotence transactionnelle.
- Accès direct PostgreSQL local bloqué par DNS (résolution AAAA seule pour `db.rrichrqyaedhlyrnsljx.supabase.co`); l'administration de la base s'effectue via Supabase Management API / Dashboard.

## Déploiement Cloudflare Workers (opérationnel)
- Projet Cloudflare `kredo` connecté au dépôt GitHub `jonet10/kredo` (branche `main`), via `@opennextjs/cloudflare@1.21.2` + `wrangler@4.177.0`.
- `wrangler.jsonc` et `open-next.config.ts` commités : corrige l'erreur `Service binding 'WORKER_SELF_REFERENCE' references Worker 'kredo-platform' which was not found`.
- Variables de build définies (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_DEMO_MODE=false`, `NEXT_PUBLIC_APP_URL`) et secret runtime (`SUPABASE_SERVICE_ROLE_KEY`).
- URL Workers : `https://kredo.kredomail0.workers.dev`. Voir `docs/DEPLOYMENT_CLOUDFLARE.md` (correctifs : `WORKER_SELF_REFERENCE -> kredo`, `npm run deploy`, `cacheComponents: false` pour compatibilité Cloudflare Workers).
- Build Cloudflare réussi (`41afd7e8-420e-4f72-8fc5-fd451f1dff92`) et vérification navigateur : `/`, `/login`, `/apply`, `/admin`, `/dashboard`, `/manifest.json`, CSS statique = 200 ; `/api/me` = 401 anonyme puis 200 après connexion `client@kredo.ht` (données Supabase réelles : « Bonjour, Jean », KYC approved, niveau 3, 1 500 G) ; `/api/admin/overview` = 403 pour un client ; aucune erreur console.

## Prochaines étapes
1. Implémenter KYC Storage, MFA admin, rate limiting distribué et notifications sécurisées.
2. Purger les comptes de test et changer tous les secrets avant toute mise en ligne.
3. Obtenir autorisations/contrats officiels avant d'activer tout feature flag réel.
4. Préparer le module commercial et l'application Android ultérieurement.
