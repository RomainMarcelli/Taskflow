# TaskFlow

Plateforme de gestion de tâches collaborative **serverless**, construite dans le cadre du TP Master 2 — *Serverless : Supabase + Azure Functions*.

## Stack

| Couche           | Outil                          | Rôle                                              |
| ---------------- | ------------------------------ | ------------------------------------------------- |
| Base de données  | Supabase (PostgreSQL + Auth)   | Schéma, authentification, RLS                     |
| Temps réel       | Supabase Realtime              | Synchronisation collaborative des tâches          |
| Stockage fichier | Uploadthing                    | Pièces jointes (images, PDF) — 2 Go gratuits      |
| Logique métier   | Azure Functions (Node 20)      | Validation, statistiques, gestion des membres     |
| Notifications    | Resend + Supabase Webhooks     | Emails d'assignation de tâches                    |
| Monitoring       | Azure Monitor / App Insights   | Métriques et alertes                              |

## Architecture

```
Taskflow/
├── taskflow-client/         # SDK Supabase : auth, CRUD, realtime, uploads
│   └── sql/                 # Schéma, RLS, seed
├── taskflow-functions/      # Azure Functions (logique métier + notifications)
└── docs/screenshots/        # Captures pour validation des phases
```

## Binôme

| Rôle                      | Responsable |
| ------------------------- | ----------- |
| Supabase & client SDK     | Mahylan     |
| Azure Functions & Resend  | binôme      |

## Démarrage rapide (client Supabase)

```bash
cp .env.example .env               # renseigner les clés (à la racine ET dans taskflow-client/)
cd taskflow-client
npm install

# 1. Créer les users alice & bob via l'admin API (idempotent)
node setup-users.js

# 2. Exécuter les SQL dans l'éditeur Supabase, dans l'ordre :
#    sql/001_schema.sql    — 6 tables + trigger updated_at
#    sql/002_rls.sql       — policies RLS sans récursion
#    sql/003_seed.sql      — profiles, projet "Refonte API", tâches
#    sql/004_realtime.sql  — ajoute tasks/comments/notifications à la
#                            publication supabase_realtime + REPLICA IDENTITY FULL
# (ou le fichier consolidé sql/000_all.sql qui concatène 1→3)

# 3. Compléter project_members si le seed a été exécuté hors-tx
node seed-members.js

# 4. Tests
node test-rls.js                          # phase 2
export PROJECT_ID=<id-du-projet>
node alice-watch.js $PROJECT_ID           # terminal 1 (phase 3)
node bob-actions.js  $PROJECT_ID          # terminal 2
node integration.js                       # phase 6 — pipeline complet (avec Azure)
```

### Scripts utilitaires

- `setup-users.js` — crée alice/bob dans auth.users (idempotent)
- `seed-members.js` — ajoute alice/bob à `project_members` + tâches assignées (idempotent)
- `inspect-db.js` — liste les tables et leur nombre de lignes
- `debug-rls.js` — inspecte ce qu'Alice voit réellement (utile pour débugger les policies)

## Phases du TP

1. Setup & modélisation de la base
2. Authentification & Row Level Security
3. CRUD, uploads de fichiers & temps réel
4. Notifications email via Azure Functions
5. Logique métier serverless (3 endpoints)
6. Intégration finale end-to-end

## Sécurité

- Toutes les clés sont stockées dans `.env` (jamais commité).
- La `service_role key` ne doit **jamais** apparaître côté navigateur — uniquement dans les Azure Functions.
- RLS activé sur toutes les tables : sans policy, un utilisateur anonyme voit 0 ligne.

## Nettoyage

Après la soutenance :

```bash
az group delete --name rg-taskflow --yes --no-wait
```

Supabase se met en pause automatiquement après 7 jours d'inactivité.
