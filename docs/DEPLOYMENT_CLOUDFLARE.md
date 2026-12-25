# Déploiement Cloudflare Workers (OpenNext) — KREDO

Le projet est connecté à GitHub `jonet10/kredo` et déployé sur Cloudflare Workers via `@opennextjs/cloudflare`.

## Configuration dans le dépôt
- `wrangler.jsonc` : `name: "kredo"` (doit correspondre au nom du Worker Cloudflare), `main: ".open-next/worker.js"`, `compatibility_flags: ["nodejs_compat", "global_fetch_strictly_public"]`, `assets`, `images`, et `WORKER_SELF_REFERENCE -> "kredo"`.
- `open-next.config.ts` : configuration OpenNext.
- `public/_headers` : cache immuable pour `/_next/static/*`.
- `.gitignore` : `.open-next`, `.dev.vars`, `.wrangler`.
- `package.json` : scripts `preview`, `deploy`, `cf-typegen` ; commande de build `npm run build` ; commande de déploiement `npm run deploy` (`opennextjs-cloudflare build && opennextjs-cloudflare deploy`).
- `next.config.ts` : `cacheComponents: false` et `partialPrefetching: false`. Avec `cacheComponents: true`, les pages HTML renvoient `error code: 1101` (« Worker's code had hung ») sur Cloudflare Workers ; `@opennextjs/cloudflare` précise que Cache Components n'est pas encore entièrement supporté.
- `eslint.config.mjs` : ignore `.open-next/**` et `.wrangler/**` (artefacts générés).

## Variables dans Cloudflare Dashboard (Settings → Variables and Secrets)
### Variables publiques (Build variables / Variables, visibles par le navigateur)
| Variable | Valeur |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://rrichrqyaedhlyrnsljx.supabase.co` (ou URL du projet de production) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clé anon/publishable du projet Supabase |
| `NEXT_PUBLIC_DEMO_MODE` | `false` |
| `NEXT_PUBLIC_APP_URL` | `https://kredo.kredomail0.workers.dev` |

### Secrets (Encrypt, jamais exposés au navigateur)
| Secret | Usage |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | lectures/écritures administratives serveur uniquement |

> Ne jamais mettre `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `SUPABASE_DB_PASSWORD` ni de token Management API dans une variable publique ou dans le dépôt.

## Vérification après déploiement
1. `GET /` → 200 et page KREDO affichée.
2. `GET /manifest.json` → 200.
3. `GET /api/me` sans session → 401 (preuve que les variables Supabase sont actives).
4. Connexion avec un compte test → `/dashboard` affiche les données Supabase.
5. `/admin` bloqué pour un client (403 sur `/api/admin/*`).

## Problèmes rencontrés et corrigés
1. `Service binding 'WORKER_SELF_REFERENCE' references Worker 'kredo-platform' which was not found.`
   Cause : `@opennextjs/cloudflare migrate` génère automatiquement un `WORKER_SELF_REFERENCE` pointant vers le nom du paquet `package.json` (`kredo-platform`) au lieu du nom du Worker Cloudflare (`kredo`).
   Solution : `wrangler.jsonc` commité avec `service: "kredo"` et `name: "kredo"`.
2. `ERROR Could not find compiled Open Next config, did you run the build command?`
   Cause : la commande de déploiement Cloudflare était `npx wrangler deploy`, qui ne lance pas `opennextjs-cloudflare build`.
   Solution : commande de déploiement `npm run deploy`.
3. `error code: 1101` sur toutes les pages HTML (`/`, `/login`, `/dashboard`…), alors que `/api/me` et `/manifest.json` répondaient.
   Cause : `cacheComponents: true` (Next.js 16) non supporté par le runtime Cloudflare Workers (avertissement `setTimeout()` + blocage du rendu).
   Solution : `cacheComponents: false` et `partialPrefetching: false` dans `next.config.ts`.

## Avant toute mise en production réelle
- Projet Supabase dédié à la production + rotation des clés.
- Purge des comptes de test (`*@kredo.ht`) et des écritures sandbox.
- Agréments légaux / contrats partenaires avant d'activer un feature flag réel.
