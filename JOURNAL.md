# Journal de bord — TaskFlow

> Suivi des phases de réalisation du TP. À remplir au fil de l'eau.
> Captures d'écran à déposer dans [`docs/screenshots/`](./docs/screenshots/).

---

## Légende

- ✅ Terminée
- 🔄 En cours
- ⏳ Pas commencée

---

## Phase 1 — Setup & Modélisation BDD

- **Statut** : ⏳ Pas commencée
- **Date de réalisation** : *à compléter*
- **Membre responsable** : Binôme

### Choix techniques faits

*à compléter*

### URLs / identifiants des services déployés

- URL projet Supabase : *à compléter*
- ID projet : *à compléter*

### Ce qui a marché

*à compléter*

### Ce qui a bloqué et comment ça a été résolu

*à compléter*

### Commandes ou code clés

*à compléter*

### Captures d'écran

*à compléter — déposer dans `docs/screenshots/phase-1-*.png`*

---

## Phase 2 — Auth & Row Level Security

- **Statut** : ⏳ Pas commencée
- **Date de réalisation** : *à compléter*
- **Membre responsable** : Binôme

### Choix techniques faits

*à compléter*

### URLs / identifiants des services déployés

*à compléter*

### Ce qui a marché

*à compléter*

### Ce qui a bloqué et comment ça a été résolu

*à compléter*

### Commandes ou code clés

*à compléter*

### Captures d'écran

*à compléter*

---

## Phase 3 — CRUD, Uploads & Realtime

- **Statut** : ⏳ Pas commencée
- **Date de réalisation** : *à compléter*
- **Membre responsable** : Binôme

### Choix techniques faits

*à compléter*

### URLs / identifiants des services déployés

*à compléter*

### Ce qui a marché

*à compléter*

### Ce qui a bloqué et comment ça a été résolu

*à compléter*

### Commandes ou code clés

*à compléter*

### Captures d'écran

*à compléter*

---

## Phase 4 — Azure Functions : Notifications email

- **Statut** : ✅ Terminée
- **Date de réalisation** : 2026-04-21
- **Membre responsable** : Romain

### Choix techniques faits

- **Runtime** : Azure Functions v4 sur Node.js 20 (Linux).
- **Syntaxe** : nouvelle syntaxe v4 (`app.http(...)` dans `src/functions/`), pas l'ancienne v3 avec `function.json`. Le PDF du TP utilise la v3 — adaptation faite à la v4.
- **Région** : `swedencentral` (cf. blocage région ci-dessous).
- **Service email** : Resend (domaine d'envoi par défaut `notifications@resend.dev` pour le moment, à remplacer par un domaine vérifié plus tard).
- **Trigger** : webhook HTTP appelé par un Database Webhook Supabase sur `UPDATE` de la table `tasks`.
- **Pas de SDK Supabase** dans la fonction : appels REST directs via `fetch` natif (Node 20) pour limiter les dépendances.

### URLs / identifiants des services déployés

- Resource Group : `rg-taskflow`
- Storage Account : `stgtaskflowrm2026`
- Function App : `fn-taskflow-rm2026`
- URL publique : <https://fn-taskflow-rm2026.azurewebsites.net>
- Endpoint fonction : `https://fn-taskflow-rm2026.azurewebsites.net/api/notify-assigned`

### Ce qui a marché

- Activation du compte **Azure for Students** (100 $ de crédit, 365 jours).
- Installation de l'**Azure CLI** et des **Azure Functions Core Tools v4**.
- Création du compte **Resend** + génération de la clé API.
- Création réussie du Resource Group, Storage Account et Function App après contournement des blocages ci-dessous.
- Initialisation du projet (`func init`) puis création de la fonction `notify-assigned` en syntaxe v4.
- **Configuration des App Settings** sur la Function App (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `RESEND_API_KEY`).
- **Déploiement réussi** sur Azure via `func azure functionapp publish fn-taskflow-rm2026`.
- **Database Webhook Supabase** créé sur la table `tasks` (événement `UPDATE`) pointant sur l'endpoint.
- **Test bout en bout validé** le 2026-04-21 : un `UPDATE` SQL sur la tâche `147dfb82-0837-423b-b9a1-011935e09334` pour assigner Romain a déclenché le webhook → email reçu sur `r.marcelli31@gmail.com` via Resend + ligne insérée dans la table `notifications` côté Supabase. Logs Application Insights : status 200, pas d'erreur.

### Ce qui a bloqué et comment ça a été résolu

| # | Blocage | Résolution |
|---|---------|------------|
| 1 | Providers `Microsoft.Storage`, `Microsoft.Web` et `Microsoft.Insights` non enregistrés sur la souscription | `az provider register --namespace Microsoft.Storage` (idem pour `Microsoft.Web` et `Microsoft.Insights`) puis attente quelques minutes |
| 2 | Régions `westeurope` et `francecentral` refusées par la policy Azure for Students | Bascule vers `swedencentral` |
| 3 | Nom `stgtaskflow` déjà pris (les noms de Storage Accounts sont globalement uniques) | Renommé en `stgtaskflowrm2026` |
| 4 | Le PDF du TP est en syntaxe Azure Functions v3 (`function.json`) mais le runtime installé est v4 | Adaptation à la nouvelle syntaxe `app.http(...)` |
| 5 | Azure CLI disparu du `PATH` système dans le terminal PowerShell intégré de VS Code (`az : The term 'az' is not recognized...`) | Contournement en utilisant le terminal **CMD** de Windows à la place de PowerShell VS Code, où le `PATH` était correctement chargé |
| 6 | `func azure functionapp publish` renvoyait `Unable to connect to Azure. Make sure you have the latest version of the Azure Functions Core Tools and are logged in` malgré une session `az` active | Relance d'une authentification fraîche via `az login --use-device-code` (le mode device code force la régénération du token et fonctionne même quand le SSO interactif a expiré silencieusement) |

### Commandes ou code clés

```bash
# Enregistrement du provider Storage
az provider register --namespace Microsoft.Storage

# Création des ressources
az group create --name rg-taskflow --location swedencentral

az storage account create \
  --name stgtaskflowrm2026 \
  --location swedencentral \
  --resource-group rg-taskflow \
  --sku Standard_LRS

az functionapp create \
  --resource-group rg-taskflow \
  --consumption-plan-location swedencentral \
  --runtime node \
  --runtime-version 20 \
  --functions-version 4 \
  --name fn-taskflow-rm2026 \
  --storage-account stgtaskflowrm2026 \
  --os-type Linux

# Initialisation du projet Functions
func init --javascript
func new --name notify-assigned --template "HTTP trigger"
```

**Configuration des App Settings sur Azure :**

```bash
az functionapp config appsettings set \
  --name fn-taskflow-rm2026 \
  --resource-group rg-taskflow \
  --settings \
    SUPABASE_URL="https://xxxxx.supabase.co" \
    SUPABASE_SERVICE_KEY="..." \
    RESEND_API_KEY="..."
```

**Déploiement (après `az login --use-device-code`) :**

```bash
func azure functionapp publish fn-taskflow-rm2026
```

**Test SQL de bout en bout** (exécuté dans l'éditeur SQL Supabase) :

```sql
UPDATE tasks
SET assigned_to = '<uuid-de-romain>'
WHERE id = '147dfb82-0837-423b-b9a1-011935e09334';
```

→ Webhook Supabase déclenché → POST sur `https://fn-taskflow-rm2026.azurewebsites.net/api/notify-assigned` → email reçu sur `r.marcelli31@gmail.com` + ligne insérée dans `notifications`.

### Corrections de robustesse post-audit

Suite à un audit du code, 3 corrections ciblées ont été appliquées dans `src/functions/notify-assigned.js`. Aucune dépendance ajoutée, signature et logique métier inchangées.

| # | Problème | Correction | Pourquoi |
|---|----------|------------|----------|
| 1 | `getUserInfo` ne vérifiait pas `userRes.ok` après l'appel à l'admin API Supabase | Ajout d'un `if (!userRes.ok) throw new Error(...)` avec status code et extrait du body | Sans ça, une erreur 4xx/5xx renvoyait un objet `{ message, code, ... }` à la place du user, et l'envoi Resend plantait avec un message obscur (`Cannot read property 'email' of undefined`). |
| 2 | Destructuring `const [profile] = await profileRes.json()` non défensif | Vérification `profileRes.ok` + `Array.isArray(profileData) ? profileData[0] : null` | Si Supabase renvoie un objet d'erreur (non-tableau), le destructuring déclenchait un `TypeError` cryptique au lieu d'un message lisible. |
| 3 | `insertNotification` ignorait le résultat du `fetch` | Capture de la réponse + `if (!res.ok) throw ...` | Bug silencieux le plus grave : un échec d'insertion en base renvoyait quand même `{ ok: true }` au webhook Supabase, masquant la perte de notification. |

Toutes ces erreurs sont désormais capturées par le `try/catch` existant du handler et propagées en HTTP 500 propre avec message explicite — visible dans les logs Application Insights.

### Étapes de clôture (toutes validées le 2026-04-21)

- [x] Configurer les App Settings sur Azure (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `RESEND_API_KEY`).
- [x] Déployer (`func azure functionapp publish fn-taskflow-rm2026`).
- [x] Créer le Database Webhook côté Supabase pointant sur l'endpoint.
- [x] Tester un assignement réel et vérifier la réception du mail.
- [x] Vérifier les logs Application Insights.

### Captures d'écran

À déposer dans `docs/screenshots/` :

| Fichier attendu                              | Contenu                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------- |
| `docs/screenshots/email_resend.png`          | Email reçu sur `r.marcelli31@gmail.com` (boîte de réception + contenu)  |
| `docs/screenshots/notification_table.png`    | Ligne insérée dans la table `notifications` côté Supabase (Table Editor) |
| `docs/screenshots/webhook_supabase.png`      | Configuration du Database Webhook côté Supabase (URL, événement, table) |
| `docs/screenshots/function_app_azure.png`    | Function App `fn-taskflow-rm2026` dans le portail Azure (vue d'ensemble + fonction `notify-assigned` listée) |

---

## Phase 5 — Azure Functions : Logique métier

- **Statut** : 🔄 En cours (code écrit, déploiement en attente)
- **Date de réalisation** : *en cours depuis 2026-04-21*
- **Membre responsable** : Romain

### Contrats des endpoints

Les contrats des 3 fonctions ont été extraits de `taskflow-client/integration.js` (script de Phase 6 livré par Mahylan) et figés dans [`docs/PHASE_5_CONTRATS.md`](./docs/PHASE_5_CONTRATS.md). Résumé :

| Fonction         | Méthode | Auth                  | Body / query                                                          | Retour clé                          |
| ---------------- | ------- | --------------------- | --------------------------------------------------------------------- | ----------------------------------- |
| `validate-task`  | POST    | Bearer (Supabase JWT) | `{ project_id, title, priority }`                                     | `{ valid, task }`                   |
| `manage-members` | POST    | Bearer (Supabase JWT) | `{ action: 'add'|'remove'|'update', project_id, target_user_id, role }` | `{ ok, member }`                  |
| `project-stats`  | GET     | À trancher            | `?project_id=...`                                                     | `{ total_tasks, completion_rate, by_status, overdue_count, active_members }` |

Toutes les fonctions doivent être en syntaxe Azure Functions v4 et utiliser `service_role` pour bypass RLS quand nécessaire (ajout de membres, lecture stats agrégées).

### Bloquants traités en pré-Phase 5

Identifiés lors de l'audit du travail du binôme (Session 4 du `CLAUDE_CODE_LOG.md`) puis traités en Session 5 :

1. **Conflit de merge non résolu dans `README.md`** — résolu par fusion intelligente des deux versions (HEAD + incoming binôme) en un README unifié couvrant les deux modules (`src/functions/` côté Romain, `taskflow-client/` côté Mahylan).
2. **Entrées `Fixed` du `CHANGELOG.md` perdues** au merge — restaurées sous une nouvelle section `[0.4.0]` avec rubriques *Ajouté* + *Corrigé*.
3. **Contrats Phase 5 dictés par `integration.js`** — figés dans `docs/PHASE_5_CONTRATS.md` pour avoir une source de vérité unique pendant l'écriture des fonctions.

### Choix techniques faits

- **Pas de SDK `@supabase/supabase-js` côté Function** : on continue avec `fetch` natif (Node 20) + appels REST/PostgREST directs comme pour `notify-assigned`. Cohérent et léger.
- **Vérification du JWT** : `GET /auth/v1/user` côté Supabase avec `apikey: SUPABASE_ANON_KEY` + `Authorization: Bearer <user_jwt>`, pour récupérer `user.id` sans dépendre du SDK. Nécessite `SUPABASE_ANON_KEY` dans les App Settings Azure (pas encore présente — à ajouter avant le déploiement).
- **Service role** : utilisé pour toutes les écritures qui doivent bypass RLS (`tasks` insert dans `validate-task`, `project_members` write dans `manage-members`, lectures globales dans `project-stats`).
- **Duplication volontaire de la vérif JWT** dans `validate-task` et `manage-members` : décision assumée pour éviter un nouveau module `src/utils/` pour 2 endpoints. Refactor à envisager en Phase 6 si un 3ᵉ endpoint apparaît.
- **`project-stats` reste anonyme** (pas de JWT requis) conformément au contrat extrait de `integration.js`. Risque assumé : une personne connaissant un `project_id` (UUID v4 — 122 bits aléatoires) peut lire les stats agrégées d'un projet. Pas de données PII exposées (juste des compteurs). Acceptable dans un contexte pédagogique.
- **Contrats respectés à la lettre** : les noms de champs en retour (`valid`, `task`, `ok`, `member`, `total_tasks`, `completion_rate`, `by_status`, `overdue_count`, `active_members`) sont identiques à ce que `taskflow-client/integration.js` consomme.

### URLs / identifiants des services déployés

- Réutilisation de la Function App existante : `fn-taskflow-rm2026`.
- Endpoints (après déploiement) :
  - `https://fn-taskflow-rm2026.azurewebsites.net/api/validate-task`
  - `https://fn-taskflow-rm2026.azurewebsites.net/api/manage-members`
  - `https://fn-taskflow-rm2026.azurewebsites.net/api/project-stats`

### Ce qui a marché

- **Les 3 fonctions écrites en syntaxe Azure Functions v4**, cohérentes avec `notify-assigned` (CommonJS, `fetch` natif, pattern `res.ok` + `throw`, `try/catch` global avec `context.error` + 500).
- Aucune nouvelle dépendance npm (`@azure/functions` déjà installé, tout le reste est natif Node 20).
- `validate-task` : pipeline complet auth → validation → vérif membre → insert.
- `manage-members` : 3 actions couvertes, garde-fou "dernier owner" implémenté pour `remove`.
- `project-stats` : 2 requêtes PostgREST en parallèle via `Promise.all`, initialisation défensive des 4 statuts à 0.

### Ce qui a bloqué et comment ça a été résolu

*à compléter pendant la phase de test / déploiement*

### Commandes ou code clés

**Tests locaux (après `func start`) :**

```bash
# validate-task — remplacer <JWT> par un token obtenu via signIn Alice
curl -X POST http://localhost:7071/api/validate-task \
  -H "Authorization: Bearer <JWT>" \
  -H "Content-Type: application/json" \
  -d '{"project_id":"<uuid-projet>","title":"Test validate","priority":"medium"}'

# manage-members — ajouter Bob au projet d'Alice
curl -X POST http://localhost:7071/api/manage-members \
  -H "Authorization: Bearer <JWT-alice>" \
  -H "Content-Type: application/json" \
  -d '{"action":"add","project_id":"<uuid>","target_user_id":"<uuid-bob>","role":"member"}'

# project-stats — anonyme
curl "http://localhost:7071/api/project-stats?project_id=<uuid>"
```

**Ajout de `SUPABASE_ANON_KEY` sur Azure (avant déploiement) :**

```bash
az functionapp config appsettings set \
  --name fn-taskflow-rm2026 \
  --resource-group rg-taskflow \
  --settings SUPABASE_ANON_KEY="..."
```

### Étapes de clôture

- [ ] Ajouter `SUPABASE_ANON_KEY` dans les App Settings de la Function App.
- [ ] Redéployer : `func azure functionapp publish fn-taskflow-rm2026`.
- [ ] Tests `curl` individuels des 3 endpoints en prod (voir commandes ci-dessus).
- [ ] Test E2E : `node taskflow-client/integration.js` avec `AZURE_FUNCTIONS_BASE_URL=https://fn-taskflow-rm2026.azurewebsites.net/api`.
- [ ] Vérifier les logs Application Insights après exécution d'`integration.js`.

### Captures d'écran

*à compléter — déposer dans `docs/screenshots/phase-5-*.png` (les 4 fonctions visibles dans le portail Azure, sortie de `integration.js` en local et en prod, logs App Insights)*

---

## Phase 6 — Intégration finale

- **Statut** : ⏳ Pas commencée
- **Date de réalisation** : *à compléter*
- **Membre responsable** : À deux

### Choix techniques faits

*à compléter*

### URLs / identifiants des services déployés

*à compléter*

### Ce qui a marché

*à compléter*

### Ce qui a bloqué et comment ça a été résolu

*à compléter*

### Commandes ou code clés

*à compléter*

### Captures d'écran

*à compléter*

---

## Bonus — Monitoring & tests de charge *(optionnel)*

- **Statut** : ⏳ Pas commencée
- **Date de réalisation** : *à compléter*
- **Membre responsable** : *à compléter*

### Choix techniques faits

*à compléter*

### URLs / identifiants des services déployés

*à compléter*

### Ce qui a marché

*à compléter*

### Ce qui a bloqué et comment ça a été résolu

*à compléter*

### Commandes ou code clés

*à compléter*

### Captures d'écran

*à compléter*
