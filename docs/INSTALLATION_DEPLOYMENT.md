# KREDO — Guide d'installation & déploiement

## Prérequis
- Node.js 20+ (testé avec v24.15.0), npm 10+
- Projet Supabase (PostgreSQL + Auth + Storage) pour passer hors mode démonstration
- CLI Supabase (`npm i -g supabase`) pour appliquer les migrations

## Installation locale
```bash
cd kredo-platform
npm install
cp .env.example .env.local
npm run dev
```
Sans configuration Supabase, l'application démarre automatiquement en **MODE DÉMONSTRATION / SANDBOX**: aucune donnée réelle, aucun mouvement d'argent, aucune recharge opérateur.

## Base de données Supabase
1. Créer un projet Supabase.
2. Lier le projet : `supabase link --project-ref <REF>`
3. Appliquer les migrations dans l'ordre :
```bash
supabase db push
# ou manuellement via SQL Editor, fichiers supabase/migrations/*.sql par ordre chronologique
```
4. Configurer `.env.local` avec `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` (serveur uniquement).
5. Activer `NEXT_PUBLIC_DEMO_MODE=false` uniquement après vérification complète (RLS, RBAC, audit, conformité).

## Migrations incluses
- `20261225004212_init_kredo_schema.sql` : tables métier, types, index, contraintes
- `20261225004213_ledger_telecom_notifications_risk.sql` : grand livre, télécom, partenaires, notifications, audit
- `20261225004214_rls_policies.sql` : RLS + fonctions de rôle
- `20261225004215_seed.sql` : rôles, permissions, produits sandbox, comptes comptables, feature flags
- `20261225004216_financial_rpcs.sql` : RPC atomiques (journal équilibré/idempotent, transitions de statut)
- `20261225004300_grants_rpcs.sql` : grants, trigger `handle_new_user`, scoring serveur, RPC de demande/décision/acceptation/décaissement/remboursement

## Sécurité avant toute activation réelle
- Vérifier `auth.uid()`, RLS et permissions sur chaque table.
- Activer MFA pour les comptes administrateurs.
- Configurer les secrets côté serveur (Vercel Environment Variables) et jamais côté client.
- Maintenir tous les feature flags à `false` (voir `.env.example` / `system_settings`).
- Obtenir les autorisations réglementaires (prêt, KYC/AML, collecte/dépôt, télécom, paiement) et contrats officiels avant activation.

## Vérification qualité
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Déploiement Cloudflare Workers (actif) & staging Vercel
- Cloudflare Workers avec OpenNext : voir [DEPLOYMENT_CLOUDFLARE.md](DEPLOYMENT_CLOUDFLARE.md).
- Staging Vercel :
  1. Créer un projet Supabase dédié au staging et appliquer les migrations.
  2. Importer le dépôt GitHub dans Vercel.
  3. Définir les variables d'environnement staging (supabase URL/anon/server key, `NEXT_PUBLIC_DEMO_MODE=true` tant que non autorisé).
  4. Déployer et vérifier `/`, `/dashboard`, `/apply`, `/admin`, `/api/loans/applications` et `/api/reports/export`.

## PWA
`public/manifest.json` et les icônes SVG sont inclus. Pour une installation Android complète, prévoir la génération d'icônes PNG 192/512 et un service worker (ou migration vers Flutter à la phase suivante).
