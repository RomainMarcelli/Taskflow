# TaskFlow

> Plateforme de gestion de tâches collaborative **serverless**, développée dans le cadre d'un TP Master 2 (binôme).

TaskFlow permet à des équipes de créer des projets, d'assigner des tâches, de discuter, de partager des fichiers et de recevoir des notifications email à l'assignation. Le tout sans serveur applicatif persistant : l'API métier vit dans des Azure Functions, la base et l'auth sont gérées par Supabase.

---

## Sommaire

- [Architecture](#architecture)
- [Stack technique](#stack-technique)
- [Structure du projet](#structure-du-projet)
- [Prérequis](#prérequis)
- [Installation locale](#installation-locale)
- [Variables d'environnement](#variables-denvironnement)
- [Lancer les fonctions en local](#lancer-les-fonctions-en-local)
- [Déploiement sur Azure](#déploiement-sur-azure)
- [Fonctions Azure exposées](#fonctions-azure-exposées)
- [Licence](#licence)

---

## Architecture

```
<<<<<<< HEAD
┌────────────────────┐         ┌──────────────────────────┐
│   Frontend (web)   │ ──────▶ │   Supabase               │
│   (à venir)        │         │   - PostgreSQL + RLS     │
└─────────┬──────────┘         │   - Auth                 │
          │                    │   - Realtime             │
          │                    │   - Storage              │
          │                    └─────────────┬────────────┘
          │                                  │
          │                                  │ Webhooks
          │                                  ▼
          │                    ┌──────────────────────────┐
          │                    │   Azure Functions v4     │
          │                    │   (Node.js 20, Linux)    │
          │                    │                          │
          │                    │   - notify-assigned      │
          │                    │   - (à venir...)         │
          │                    └─────┬────────────┬───────┘
          │                          │            │
          │                          ▼            ▼
          │                    ┌──────────┐ ┌──────────────┐
          └───────────────────▶│  Resend  │ │ Uploadthing  │
                               │  Emails  │ │   Fichiers   │
                               └──────────┘ └──────────────┘
```

Flux principal d'une notification :

1. Un utilisateur assigne une tâche dans l'app → `UPDATE` sur `tasks` côté Supabase.
2. Un **Database Webhook** Supabase POST le payload à la Function App.
3. La fonction `notify-assigned` lit l'email de l'assigné, envoie un mail via Resend et insère une ligne dans `notifications` (consommée en temps réel par le front via Supabase Realtime).

---

## Stack technique

| Couche            | Techno                                  | Responsable |
| ----------------- | --------------------------------------- | ----------- |
| Base de données   | Supabase PostgreSQL + RLS               | Binôme      |
| Authentification  | Supabase Auth                           | Binôme      |
| Temps réel        | Supabase Realtime                       | Binôme      |
| Stockage fichiers | Uploadthing                             | Binôme      |
| API métier        | Azure Functions v4 (Node.js 20, Linux)  | Romain      |
| Emails            | Resend                                  | Romain      |
| Hébergement Azure | Resource Group `rg-taskflow` (Sweden C) | Romain      |

---

## Structure du projet

```
taskflow/
├── src/
│   └── functions/
│       └── notify-assigned.js     # Email à l'assignation d'une tâche
├── docs/
│   └── screenshots/               # Captures pour le JOURNAL
├── host.json                      # Config runtime Azure Functions
├── local.settings.json            # Variables locales (NON commité)
├── .env.example                   # Template des variables d'env
├── .funcignore                    # Exclusions au déploiement
├── .gitignore
├── package.json
├── README.md                      # Ce fichier
├── JOURNAL.md                     # Journal de bord du TP
├── CHANGELOG.md                   # Historique des modifications
└── CLAUDE_CODE_LOG.md             # Journal des interventions Claude Code (audits, corrections, recommandations)
```

---

## Prérequis

- **Node.js** 20 ou supérieur
- **Azure Functions Core Tools v4** : [Documentation officielle](https://learn.microsoft.com/azure/azure-functions/functions-run-local)
- **Azure CLI** (`az`) : [Documentation officielle](https://learn.microsoft.com/cli/azure/install-azure-cli)
- Un compte **Azure** (Azure for Students suffit)
- Un projet **Supabase** actif
- Un compte **Resend** avec une clé API
- (Optionnel) Un compte **Uploadthing**

---

## Installation locale

```bash
# 1. Cloner le dépôt
git clone <url-du-repo>
cd taskflow

# 2. Installer les dépendances
npm install

# 3. Copier le template des variables d'environnement
cp .env.example .env
# Puis éditer .env avec les vraies valeurs

# 4. Compléter local.settings.json (cf. section ci-dessous)
```

---

## Variables d'environnement

Le runtime Azure Functions lit ses variables depuis :

- **En local** : `local.settings.json` (section `Values`)
- **Sur Azure** : *Configuration → Application settings* de la Function App

### Variables requises

| Nom                    | Description                                    |
| ---------------------- | ---------------------------------------------- |
| `SUPABASE_URL`         | URL du projet Supabase                         |
| `SUPABASE_ANON_KEY`    | Clé anonyme publique                           |
| `SUPABASE_SERVICE_KEY` | Clé `service_role` (secret, jamais côté front) |
| `RESEND_API_KEY`       | Clé API Resend                                 |
| `UPLOADTHING_SECRET`   | Secret Uploadthing (si utilisé côté Function)  |
| `UPLOADTHING_APP_ID`   | App ID Uploadthing                             |

### Exemple de `local.settings.json`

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
# Login Azure
az login

# Publier la Function App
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

| Fonction          | Méthode | URL                                                                 | Rôle                                            |
| ----------------- | ------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| `notify-assigned` | POST    | `https://fn-taskflow-rm2026.azurewebsites.net/api/notify-assigned`  | Email à l'utilisateur assigné à une tâche       |

D'autres fonctions de logique métier seront ajoutées en Phase 5 (cf. [JOURNAL.md](./JOURNAL.md)).

---

## Licence

Projet **pédagogique** réalisé dans le cadre d'un TP de Master 2. Aucune utilisation commerciale prévue.
=======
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
>>>>>>> ec2fb0f88cf8a4ec3c4034ac0fd0bae37605a2bd
