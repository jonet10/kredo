# DEPLOYMENT / ROLLBACK — Phase 4

## État
- Migrations Phase 4 **appliquées** sur Supabase `kredo-haiti` (`rrichrqyaedhlyrnsljx`) : 0001→0005.
- Code Phase 4 présent en local (non déployé en production Cloudflare, non poussé).
- **Aucun déploiement production effectué.**

## Pré-déploiement (obligatoire)
1. Validation explicite utilisateur.
2. `npm run lint && npm run typecheck && npm run build && npm test` (OK localement).
3. E2E local sur serveur de test (`npm run test:e2e` avec serveur lancé).
4. Vérifier `wrangler whoami` = `kredomail0@gmail.com`.
5. Push GitHub `jonet10/kredo` `main` puis `npm run deploy`.

## Vérification post-déploiement
- `/`, `/login`, `/dashboard`, `/admin`, `/business`, `/score`, `/disputes`, `/telecom`, `/wallet`.
- `/Logo.png` 200, `/Fond.png` 200.
- Login admin/client, 0 erreur console, sandbox banner visible.
- API: `/api/core/modules`, `/api/core/catalog`, `/api/me` (champs additifs).

## Rollback applicatif
- Redéployer le commit stable `0678fe2` depuis le compte Cloudflare autorisé.
- Ne pas supprimer les données.

## Rollback DB (destructif Phase 4, seulement si validé)
1. Sauvegarde/point de contrôle.
2. Exécuter `supabase/rollback/20261226_rollback.sql`.
3. Réappliquer dans l'ordre: `20261225004214_rls_policies.sql`, `20261225004216_financial_rpcs.sql`, `20261225004300_grants_rpcs.sql` (+ seed si nécessaire).
4. Revalider `npm test` + E2E.

## Blocages externes (inchangés)
- MonCash/NatCash/Digicel/Natcom/bank/custody/KYC SMS : non intégrés (sandbox/bloqué). Aucune activation réelle.