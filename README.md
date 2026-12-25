# KREDO

Plateforme FinTech de microcrédit et services financiers en Haïti (HTG). MVP prioritaire: **microcrédit d'urgence**, connecté à Supabase et exécuté en **mode sandbox** (données réelles persistées, aucun mouvement de fonds réel).

## Démarrage rapide
```bash
cd kredo-platform
npm install
cp .env.example .env.local   # renseigner les clés Supabase (jamais commitées)
npm run dev
```
Ouvrir `http://localhost:3000`. Appliquer les migrations SQL (`supabase/migrations/`, dans l'ordre) puis créer les comptes de test sandbox:
```bash
node scripts/seed-users.mjs
```
Comptes de test: `client@kredo.ht` (KYC approuvé), `client2@kredo.ht` (sans KYC), `agent@kredo.ht`, `finance@kredo.ht`, `admin@kredo.ht` — mot de passe `KredoTest!2026` (ou `KREDO_TEST_PASSWORD`). **À supprimer avant production.**

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Installation & déploiement](docs/INSTALLATION_DEPLOYMENT.md)
- [Déploiement Cloudflare Workers](docs/DEPLOYMENT_CLOUDFLARE.md)
- [API](docs/API.md)
- [Rapport de sécurité](docs/SECURITY_REPORT.md)
- [Rapport des tests](docs/TEST_REPORT.md)
- [Intégrations bloquées](docs/BLOCKED_INTEGRATIONS.md)
- [Statut du projet](PROJECT_STATUS.md)

## Vérification
```bash
npm run lint && npm run typecheck && npm test && npm run build
# Avec le serveur de dev lancé et les comptes de test créés :
npm run test:e2e
```

## Avertissement réglementaire
KREDO n'est pas présenté comme agréé. Les décaissements, collectes, recharges opérateur, garde de fonds et marketplace restent désactivés tant que les autorisations et contrats officiels ne sont pas obtenus.
