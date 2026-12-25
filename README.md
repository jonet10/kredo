# KREDO

Plateforme FinTech de microcrédit et services financiers en Haïti (HTG). MVP prioritaire: **microcrédit d'urgence**, exécuté par défaut en **mode démonstration / sandbox** sans mouvement de fonds réel.

## Démarrage rapide
```bash
cd kredo-platform
npm install
npm run dev
```
Ouvrir `http://localhost:3000`. Copier `.env.example` vers `.env.local` pour connecter Supabase.

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Installation & déploiement](docs/INSTALLATION_DEPLOYMENT.md)
- [API](docs/API.md)
- [Rapport de sécurité](docs/SECURITY_REPORT.md)
- [Rapport des tests](docs/TEST_REPORT.md)
- [Intégrations bloquées](docs/BLOCKED_INTEGRATIONS.md)
- [Statut du projet](PROJECT_STATUS.md)

## Vérification
```bash
npm run lint && npm test && npm run build
```

## Avertissement réglementaire
KREDO n'est pas présenté comme agréé. Les décaissements, collectes, recharges opérateur, garde de fonds et marketplace restent désactivés tant que les autorisations et contrats officiels ne sont pas obtenus.
