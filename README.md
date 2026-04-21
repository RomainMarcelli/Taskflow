# TaskFlow

> Plateforme de gestion de tâches collaborative **serverless**, développée dans le cadre d'un TP Master 2 (binôme).

TaskFlow permet à des équipes de créer des projets, d'assigner des tâches, de discuter, de partager des fichiers et de recevoir des notifications email à l'assignation. Le tout sans serveur applicatif persistant : l'API métier vit dans des Azure Functions, la base et l'auth sont gérées par Supabase.

---

## Sommaire

- [Architecture](#architecture)
- [Binôme](#binôme)
- [Stack technique](#stack-technique)
- [Structure du projet](#structure-du-projet)
- [Prérequis](#prérequis)
- [Démarrage rapide](#démarrage-rapide)
- [Variables d'environnement](#variables-denvironnement)
- [Lancer les fonctions en local](#lancer-les-fonctions-en-local)
- [Déploiement sur Azure](#déploiement-sur-azure)
- [Fonctions Azure exposées](#fonctions-azure-exposées)
- [Phases du TP](#phases-du-tp)
- [Sécurité](#sécurité)
- [Nettoyage](#nettoyage)
- [Licence](#licence)

---

## Architecture

```
┌─────────────────────┐         ┌──────────────────────────┐
│  taskflow-client/   │ ──────▶ │   Supabase               │
│  SDK Node (ESM)     │   SDK   │   - PostgreSQL + RLS     │
│  auth · CRUD · RT   │         │   - Auth                 │
└─────────┬───────────┘         │   - Realtime             │
          │                     │   - Storage              │
          │                     └─────────────┬────────────┘
          │                                   │
          │                                   │ Database webhooks
          │                                   ▼
          │                     ┌──────────────────────────┐
          │      HTTP REST      │   src/functions/         │
          ├────────────────────▶│   Azure Functions v4     │
          │                     │   (Node.js 20, Linux)    │
          │                     │                          │
          │                     │   - notify-assigned      │
          │                     │   - validate-task   *    │
          │                     │   - project-stats   *    │
          │                     │   - manage-members  *    │
          │                     └─────┬────────────┬───────┘
          │                           │            │
          │                           ▼            ▼
          │                     ┌──────────┐ ┌──────────────┐
          └────────────────────▶│  Resend  │ │ Uploadthing  │
                                │  Emails  │ │   Fichiers   │
                                └──────────┘ └──────────────┘

                                 * = à venir en Phase 5
```

Flux principal d'une notification :

1. Un utilisateur assigne une tâche dans l'app → `UPDATE` sur `tasks` côté Supabase.
2. Un **Database Webhook** Supabase POST le payload à la Function App.
3. La fonction `notify-assigned` lit l'email de l'assigné, envoie un mail via Resend et insère une ligne dans `notifications` (consommée en temps réel par le front via Supabase Realtime).

---

## Binôme

| Rôle                                       | Responsable |
| ------------------------------------------ | ----------- |
| Supabase, schéma SQL, RLS & SDK client     | Mahylan     |
| Azure Functions, Resend & infra Azure      | Romain      |
| Phase 6 (intégration end-to-end)           | À deux      |

---

## Stack technique

| Couche            | Techno                                  | Phase   |
| ----------------- | --------------------------------------- | ------- |
| Base de données   | Supabase PostgreSQL + RLS               | 1       |
| Authentification  | Supabase Auth                           | 2       |
| Temps réel        | Supabase Realtime                       | 3       |
| Stockage fichiers | Uploadthing                             | 3       |
| API métier        | Azure Functions v4 (Node.js 20, Linux)  | 4 & 5   |
| Emails            | Resend                                  | 4       |
| Hébergement Azure | Resource Group `rg-taskflow` (Sweden C) | 4       |

---

## Structure du projet

```
taskflow/
├── src/
│   └── functions/                # Azure Functions (Romain — Phases 4 & 5)
│       └── notify-assigned.js
├── taskflow-client/              # SDK Supabase Node ESM (Mahylan — Phases 1-3)
│   ├── client.js                 # createClient anon + admin
│   ├── auth.js                   # signUp / signIn / signOut
│   ├── tasks.js                  # CRUD tâches + commentaires
│   ├── realtime.js               # subscribeToProject (tasks + comments + presence)
│   ├── upload.js                 # Uploadthing FileRouter + helpers
│   ├── integration.js            # Script Phase 6 (E2E)
│   ├── test-rls.js               # Tests RLS (Phase 2)
│   ├── alice-watch.js            # Terminal observateur Realtime
│   ├── bob-actions.js            # Terminal acteur (Phase 3)
│   ├── setup-users.js            # Crée alice/bob via admin API
│   ├── seed-members.js           # Complète project_members + tâches
│   ├── inspect-db.js             # Compte les rows par table
│   ├── debug-rls.js              # Inspecte ce qu'Alice voit
│   ├── sql/                      # Schéma + RLS + seed + realtime
│   │   ├── 001_schema.sql
│   │   ├── 002_rls.sql
│   │   ├── 003_seed.sql
│   │   ├── 004_realtime.sql
│   │   └── 000_all.sql
│   └── package.json              # ESM, dépendances Supabase + Uploadthing
├── docs/
│   ├── screenshots/              # Captures pour le JOURNAL
│   └── PHASE_5_CONTRATS.md       # Contrats des endpoints Phase 5
├── host.json                     # Config runtime Azure Functions
├── local.settings.json           # Variables locales Functions (NON commité)
├── .env.example                  # Template des variables d'env
├── .funcignore                   # Exclusions au déploiement Azure
├── .gitignore
├── package.json                  # Dépendances Azure Functions
├── README.md                     # Ce fichier
├── JOURNAL.md                    # Journal de bord du TP (6 phases + bonus)
├── CHANGELOG.md                  # Historique des modifications
└── CLAUDE_CODE_LOG.md            # Journal des interventions Claude Code
```

---

## Prérequis

- **Node.js** 20 ou supérieur
- **Azure Functions Core Tools v4** : [Documentation officielle](https://learn.microsoft.com/azure/azure-functions/functions-run-local)
- **Azure CLI** (`az`) : [Documentation officielle](https://learn.microsoft.com/cli/azure/install-azure-cli)
- Un compte **Azure** (Azure for Students suffit)
- Un projet **Supabase** actif
- Un compte **Resend** avec une clé API
- Un compte **Uploadthing** (gratuit jusqu'à 2 Go)

---

## Démarrage rapide

Le projet contient deux modules JavaScript indépendants : les Azure Functions (`src/functions/`) et le SDK client Supabase (`taskflow-client/`). Les deux ont leur propre `package.json` et leur propre `.env`.

### Côté Azure Functions (Romain — Phases 4 & 5)

```bash
git clone <url-du-repo>
cd taskflow

# Installation
npm install

# Configuration locale
cp .env.example .env                    # renseigner les valeurs réelles
# Compléter aussi local.settings.json (cf. section Variables d'environnement)

# Lancer les fonctions en local
npm start                               # équivalent à `func start`
```

### Côté client Supabase (Mahylan — Phases 1-3)

```bash
cd taskflow-client
npm install

# Renseigner les clés (à la racine ET dans taskflow-client/)
cp .env.example .env

# 1. Créer les utilisateurs alice & bob via l'admin API (idempotent)
node setup-users.js

# 2. Exécuter les SQL dans l'éditeur Supabase, dans l'ordre :
#    sql/001_schema.sql    — 6 tables + trigger updated_at
#    sql/002_rls.sql       — policies RLS sans récursion
#    sql/003_seed.sql      — profiles, projet "Refonte API", tâches
#    sql/004_realtime.sql  — ajoute tasks/comments/notifications à la
#                            publication supabase_realtime + REPLICA IDENTITY FULL
# (ou le fichier consolidé sql/000_all.sql)

# 3. Compléter project_members si le seed a été exécuté hors-tx
node seed-members.js

# 4. Tests
node test-rls.js                          # phase 2
export PROJECT_ID=<id-du-projet>
node alice-watch.js $PROJECT_ID           # terminal 1 (phase 3)
node bob-actions.js  $PROJECT_ID          # terminal 2
node integration.js                       # phase 6 — pipeline complet (avec Azure)
```

---

## Variables d'environnement

Le runtime Azure Functions lit ses variables depuis :

- **En local** : `local.settings.json` (section `Values`)
- **Sur Azure** : *Configuration → Application settings* de la Function App

### Variables requises

| Nom                    | Description                                    | Utilisé par |
| ---------------------- | ---------------------------------------------- | ----------- |
| `SUPABASE_URL`         | URL du projet Supabase                         | client + Functions |
| `SUPABASE_ANON_KEY`    | Clé anonyme publique                           | client      |
| `SUPABASE_SERVICE_KEY` | Clé `service_role` (secret, jamais côté front) | Functions   |
| `RESEND_API_KEY`       | Clé API Resend                                 | Functions   |
| `UPLOADTHING_SECRET`   | Secret Uploadthing                             | client (uploads serveur) |
| `UPLOADTHING_APP_ID`   | App ID Uploadthing                             | client      |
| `ALICE_EMAIL` / `ALICE_PASSWORD` | Compte de test Alice                 | scripts client |
| `BOB_EMAIL` / `BOB_PASSWORD`     | Compte de test Bob                   | scripts client |
| `AZURE_FUNCTIONS_BASE_URL`       | URL publique de la Function App      | `integration.js` |

### Exemple de `local.settings.json` (côté Functions)

```json
{
  "IsEncrypted": false,
  "Values": {
    "FUNCTIONS_WORKER_RUNTIME": "node",
    "AzureWebJobsStorage": "UseDevelopmentStorage=true",
    "SUPABASE_URL": "https://xxxxx.supabase.co",
    "SUPABASE_SERVICE_KEY": "...",
    "RESEND_API_KEY": "..."
  }
}
```

> Ce fichier est dans `.gitignore` : il ne doit **jamais** être commité.

---

## Lancer les fonctions en local

```bash
npm start
# équivalent à : func start
```

Les fonctions sont exposées sur `http://localhost:7071/api/<nom-fonction>`.

Test rapide de `notify-assigned` (simulateur de webhook Supabase) :

```bash
curl -X POST http://localhost:7071/api/notify-assigned \
  -H "Content-Type: application/json" \
  -d '{
    "type": "UPDATE",
    "record":     { "id": 1, "title": "Test", "priority": "high", "assigned_to": "<user-uuid>" },
    "old_record": { "id": 1, "title": "Test", "priority": "high", "assigned_to": null }
  }'
```

---

## Déploiement sur Azure

### Ressources déjà provisionnées

- Resource Group : `rg-taskflow`
- Storage Account : `stgtaskflowrm2026`
- Function App    : `fn-taskflow-rm2026`
- Région          : `swedencentral`
- URL publique    : <https://fn-taskflow-rm2026.azurewebsites.net>

### Déployer le code

```bash
az login                                    # ou : az login --use-device-code
func azure functionapp publish fn-taskflow-rm2026
```

### Configurer les variables sur Azure

```bash
az functionapp config appsettings set \
  --name fn-taskflow-rm2026 \
  --resource-group rg-taskflow \
  --settings \
    SUPABASE_URL="https://xxxxx.supabase.co" \
    SUPABASE_SERVICE_KEY="..." \
    RESEND_API_KEY="..."
```

---

## Fonctions Azure exposées

| Fonction          | Méthode | URL                                                                 | Rôle                                            | Phase |
| ----------------- | ------- | ------------------------------------------------------------------- | ----------------------------------------------- | ----- |
| `notify-assigned` | POST    | `https://fn-taskflow-rm2026.azurewebsites.net/api/notify-assigned`  | Email à l'utilisateur assigné à une tâche       | 4 ✅ |
| `validate-task`   | POST    | `…/api/validate-task`                                               | Validation + insertion d'une tâche               | 5 ⏳ |
| `manage-members`  | POST    | `…/api/manage-members`                                              | Add / remove / update role d'un membre projet    | 5 ⏳ |
| `project-stats`   | GET     | `…/api/project-stats?project_id=…`                                  | Statistiques agrégées d'un projet                | 5 ⏳ |

Les contrats détaillés des fonctions Phase 5 sont figés dans [`docs/PHASE_5_CONTRATS.md`](./docs/PHASE_5_CONTRATS.md) (extraits depuis `taskflow-client/integration.js`).

---

## Phases du TP

1. **Setup & modélisation de la base** (Mahylan) — schéma SQL, 6 tables, triggers
2. **Authentification & Row Level Security** (Mahylan) — Supabase Auth + RLS sans récursion
3. **CRUD, uploads de fichiers & temps réel** (Mahylan) — SDK client + Realtime + Uploadthing
4. **Notifications email via Azure Functions** (Romain) ✅ — `notify-assigned` + webhook Supabase
5. **Logique métier serverless** (Romain) — 3 endpoints : `validate-task`, `manage-members`, `project-stats`
6. **Intégration finale end-to-end** (à deux) — script `integration.js`

Détails et avancement dans [`JOURNAL.md`](./JOURNAL.md).

---

## Sécurité

- Toutes les clés sont stockées dans `.env` / `local.settings.json` (jamais commités).
- La `service_role key` ne doit **jamais** apparaître côté navigateur — uniquement dans les Azure Functions.
- RLS activée sur toutes les tables : sans policy, un utilisateur anonyme voit 0 ligne.
- L'endpoint `notify-assigned` est actuellement en `authLevel: 'anonymous'`. À sécuriser via un secret partagé (header custom validé côté Function) avant la Phase 6.

---

## Nettoyage

Après la soutenance :

```bash
az group delete --name rg-taskflow --yes --no-wait
```

Supabase se met en pause automatiquement après 7 jours d'inactivité.

---

## Licence

Projet **pédagogique** réalisé dans le cadre d'un TP de Master 2. Aucune utilisation commerciale prévue.
