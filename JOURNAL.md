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

- **Statut** : ⏳ Pas commencée
- **Date de réalisation** : *à compléter*
- **Membre responsable** : Romain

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
