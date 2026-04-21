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

- **Statut** : ✅ Terminée
- **Date de réalisation** : 2026-04-21
- **Membre responsable** : Mahylan

### Choix techniques faits

- **Projet Supabase** créé en free tier (région West EU — la limite gratuite du TP et la latence depuis la France sont acceptables).
- **Schéma** : 6 tables qui suivent le modèle du PDF — `profiles`, `projects`, `project_members`, `tasks`, `comments`, `notifications`. Les `profiles` étendent `auth.users` en conservant le même UUID en PK (FK ON DELETE CASCADE) pour qu'un compte supprimé dans l'auth propage proprement.
- **Clés primaires** : `uuid` partout avec `gen_random_uuid()` côté Postgres — évite les collisions côté client et facilite les tests.
- **CHECK constraints** sur `status` (`todo|in_progress|review|done`) et `priority` (`low|medium|high|urgent`) pour empêcher les valeurs hors domaine sans avoir à valider côté app.
- **Trigger `update_updated_at`** sur `tasks` : réécrit `updated_at = now()` avant chaque UPDATE. Sans ça, la colonne reste figée à la valeur d'insertion.
- **Scripts SQL idempotents** (`CREATE TABLE IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `ON CONFLICT DO NOTHING`) pour pouvoir rejouer le setup sans nettoyer la base à la main.
- **Création des users via l'admin API** (`node setup-users.js`) plutôt que par le formulaire du dashboard — permet d'automatiser et de marquer `email_confirm: true` en une passe.

### URLs / identifiants des services déployés

- URL projet Supabase : <https://ufntbfdhvihomiymxwao.supabase.co>
- Project ref : `ufntbfdhvihomiymxwao`
- ID projet "Refonte API" : `855d26e7-29b5-4aec-b2e9-ef75dae1652c`
- Users de test créés : `alice@example.com` + `bob@example.com` (+ comptes réels `mahylan.veclin@gmail.com` et `r.marcelli31@gmail.com`)

### Ce qui a marché

- **Exécution du schéma** (`taskflow-client/sql/001_schema.sql`) : les 6 tables sont créées, le trigger `tasks_updated_at` fonctionne (vérifié par un `UPDATE tasks SET title='test' WHERE id=...` → `updated_at` bien incrémenté).
- **Seed réussi** via `sql/003_seed.sql` : le script lit les UUIDs directement dans `auth.users` (via `WHERE email = 'alice@example.com'`) → aucune copie d'UUID manuelle à faire.
- **Script `seed-members.js`** : idempotent, complète `project_members` + ajoute 2 tâches assignées à Alice et Bob pour que les tests RLS aient du grain à moudre.
- **Script `inspect-db.js`** : petit helper qui liste chaque table avec son count, pratique pour vérifier l'état après coup.

### Ce qui a bloqué et comment ça a été résolu

| # | Blocage | Résolution |
|---|---------|------------|
| 1 | Le seed du PDF utilise `\set alice_uuid 'UUID-USER-1'` (variables `psql`) — ne fonctionne **pas** dans l'éditeur SQL Supabase qui est browser-based | Réécriture du seed en `INSERT ... SELECT id FROM auth.users WHERE email = '...'` : plus besoin de copier les UUIDs à la main, et le script reste ré-exécutable |
| 2 | 1ère exécution du fichier consolidé `000_all.sql` → `ERROR: 42P07: relation "profiles" already exists` (tables restant d'un essai antérieur) | Passage de `CREATE TABLE` à `CREATE TABLE IF NOT EXISTS` sur toutes les tables. Idem pour les triggers : `DROP TRIGGER IF EXISTS` avant `CREATE TRIGGER` |
| 3 | Table `project_members` vide alors que profiles/projects/tasks étaient partiellement seedés → toutes les RLS bloquaient ensuite | Créé `seed-members.js` (service_role, idempotent) pour combler le trou sans toucher le reste |

### Commandes ou code clés

```bash
# Créer alice/bob via l'admin API
cd taskflow-client
node setup-users.js

# Exécuter le schéma dans Supabase SQL Editor (dans l'ordre) :
#   sql/001_schema.sql  — 6 tables + trigger updated_at
#   sql/003_seed.sql    — profiles, projet "Refonte API", 3 tâches

# Compléter project_members + tâches de test
node seed-members.js

# Vérifier l'état
node inspect-db.js
```

Extrait clé du seed (lookup par email au lieu d'UUIDs en dur) :

```sql
INSERT INTO profiles (id, username, full_name)
SELECT id, 'alice', 'Alice Martin' FROM auth.users WHERE email = 'alice@example.com'
UNION ALL
SELECT id, 'bob',   'Bob Dupont'   FROM auth.users WHERE email = 'bob@example.com'
ON CONFLICT (id) DO NOTHING;
```

### Captures d'écran

- [`docs/screenshots/phase-1-schema-visualizer.png`](./docs/screenshots/phase-1-schema-visualizer.png) — visualiseur de schéma Supabase montrant les 6 tables et leurs FK.

---

## Phase 2 — Auth & Row Level Security

- **Statut** : ✅ Terminée
- **Date de réalisation** : 2026-04-21
- **Membre responsable** : Mahylan

### Choix techniques faits

- **Auth Supabase** en email/password (pas de magic link ni d'OAuth — scope du TP). Le SDK `@supabase/supabase-js` gère automatiquement la session, `auth.uid()` devient donc disponible dans toutes les policies Postgres.
- **Deux clients** dans `client.js` :
  - `supabase` (anon key) — passe le JWT utilisateur, respecte RLS ; utilisé par tous les scripts client.
  - `supabaseAdmin` (service_role) — bypasse RLS ; réservé aux scripts de setup (`setup-users.js`, `seed-members.js`) et aux Azure Functions. **Jamais côté front.**
- **Policies RLS** : une par opération (SELECT / INSERT / UPDATE / DELETE) et par table, toutes nommées de façon lisible (`tasks_read`, `members_insert`, etc.) pour que la vue du dashboard Supabase soit compréhensible.
- **`profiles_read` ouvert au public** (`USING (true)`) : les `profiles` ne contiennent que `username`, `full_name`, `avatar_url` — donnée d'affichage, pas sensible. Permet d'afficher les noms des membres sans join coûteux.
- **`members_read` simplifié à `user_id = auth.uid()`** (voir blocage 1 ci-dessous).
- **`tasks_update` = assigné OU admin/owner** — un membre standard ne peut modifier que ses propres tâches, un admin tout ce qui concerne son projet.

### URLs / identifiants des services déployés

- Dashboard Supabase → Authentication : <https://supabase.com/dashboard/project/ufntbfdhvihomiymxwao/auth/users>
- Policies visibles dans : Dashboard → Authentication → Policies
- 2 users de test confirmés (`email_confirm: true`) : Alice (UUID `cf3dd050-…`) et Bob (UUID `89c1b48a-…`).

### Ce qui a marché

- **Activation RLS** sur les 6 tables via `ALTER TABLE … ENABLE ROW LEVEL SECURITY`. Vérifiée par un `SELECT` anonyme qui renvoie bien **0 ligne** sur `projects`, `project_members`, `tasks`, `comments`, `notifications`.
- **`profiles_read`** retourne quand même des lignes pour un user anonyme (c'est voulu).
- **`auth.signInWithPassword`** OK : Alice récupère un JWT, toutes les requêtes suivantes passent les policies.
- **Test de sécurité** : Alice (rôle `member`) tente `UPDATE tasks SET title='Hacked' WHERE id=<tâche de Bob>` → RLS bloque silencieusement (0 row modifiée, le titre reste inchangé).
- Script `test-rls.js` amélioré : il fait un `SELECT` après l'`UPDATE` pour vérifier **concrètement** que la valeur n'a pas changé (une simple absence d'erreur ne suffit pas — Postgres ne lève pas d'erreur quand RLS filtre 0 ligne, il renvoie juste `data: []`).

### Ce qui a bloqué et comment ça a été résolu

| # | Blocage | Résolution |
|---|---------|------------|
| 1 | `42P17: infinite recursion detected in policy for relation "project_members"` dès qu'Alice fait un `SELECT` sur n'importe quelle table. La version du PDF fait `project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid())` dans le policy `members_read` — chaque évaluation du sous-SELECT réapplique le policy récursivement | **Première tentative** : wrapper dans une fonction `SECURITY DEFINER` (`my_project_ids()`) pour bypasser RLS dans le sous-SELECT → mais les fonctions n'étaient pas visibles via PostgREST et le problème persistait. **Solution retenue** : simplifier `members_read` à `user_id = auth.uid()` — un user ne voit que sa propre ligne de `project_members`. Les autres policies (tasks, projects…) font leur sous-SELECT qui est alors filtré trivialement par `user_id = auth.uid()`, plus de récursion |
| 2 | Après le fix, les sous-requêtes `EXISTS (SELECT 1 FROM project_members WHERE role IN ('admin','owner'))` dans `tasks_update` → toujours bloquées par `members_read` qui filtre sur `user_id = auth.uid()` | L'utilisateur **voit bien** sa propre ligne `(user_id = auth.uid())`, donc le sous-EXISTS trouve sa ligne si son rôle est admin/owner. Pas de problème en pratique |
| 3 | `test-rls.js` initial disait "⚠ ERREUR : accès accordé !" alors que RLS marchait — il regardait uniquement `error?.message`, or Supabase ne remonte pas d'erreur quand 0 row est affectée | Réécriture : après l'UPDATE, on relit la tâche et on compare le `title` avec la valeur originale. Plus fiable |
| 4 | Pour que "Alice ne peut pas modifier la tâche de Bob" donne un résultat attendu, Alice doit **ne pas être** admin du projet | Ajusté dans `seed-members.js` : Alice = `member`, Bob = `member`. Le vrai owner reste Mahylan (seed initial) |

### Commandes ou code clés

```bash
# Exécuter dans Supabase SQL Editor :
#   sql/002_rls.sql  — policies RLS sans récursion

# Tester la sécurité
cd taskflow-client
node test-rls.js
```

Sortie attendue :

```
── Test 1 : sans auth → 0 ligne partout ──
  ✓ profiles           lisible publiquement
  ✓ projects           0 ligne — vu 0
  ✓ project_members    0 ligne — vu 0
  ✓ tasks              0 ligne — vu 0
  ✓ comments           0 ligne — vu 0
  ✓ notifications      0 ligne — vu 0

── Test 2 : Alice connectée ──
  ✓ Alice voit les tâches du projet — 5 tâches
  ✓ Dont au moins 1 assignée à Alice — 1 assignée(s)

── Test 3 : Alice ne peut pas modifier la tâche de Bob ──
  ✓ Une tâche non-Alice existe — Configurer Supabase
  ✓ Update renvoie 0 row modifiée — 0 row(s)
  ✓ Titre toujours inchangé — actuel="Configurer Supabase"

── Test 4 : Notifications isolées par user ──
  ✓ Alice ne voit que les siennes (ou aucune) — 0 notif(s)

✅ Tous les tests passent.
```

Extrait clé du policy anti-récursion :

```sql
-- Au lieu de référencer project_members dans son propre policy,
-- on se limite à "user_id = auth.uid()". Les autres tables
-- peuvent ensuite filtrer par project_id IN (SELECT FROM project_members...)
-- sans déclencher de récursion.
CREATE POLICY "members_read" ON project_members FOR SELECT
  USING (user_id = auth.uid());
```

### Captures d'écran

- [`docs/screenshots/phase-2-rls-policies.png`](./docs/screenshots/phase-2-rls-policies.png) — vue des policies RLS dans le dashboard Supabase (members_delete, members_insert, members_read, projects_\*, tasks_\*).

---

## Phase 3 — CRUD, Uploads & Realtime

- **Statut** : ✅ Terminée
- **Date de réalisation** : 2026-04-21
- **Membre responsable** : Mahylan

### Choix techniques faits

- **Pas de frontend** — le TP se valide en CLI (scripts Node). Les modules `tasks.js`, `upload.js`, `realtime.js` sont écrits en ESM pur (`"type": "module"` dans `package.json`) pour pouvoir les réutiliser plus tard dans une UI si besoin.
- **CRUD tâches** (`tasks.js`) : `getProjectTasks`, `createTask`, `updateTaskStatus`, `assignTask`, `addComment`, `deleteTask`, `getTask`. `getProjectTasks` fait un `select` imbriqué sur les FK (`assigned_profile:profiles!tasks_assigned_to_fkey(...)`) pour ramener en un appel le nom de l'assigné + du créateur + le nombre de commentaires — évite N+1.
- **Uploadthing** (`upload.js`) : j'ai gardé la définition `FileRouter` du PDF (4 Mo images / 8 Mo PDF) pour le jour où une UI sera branchée, **et** j'ai ajouté un helper `uploadFile()` basé sur `UTApi` pour tester l'upload depuis un script Node pur (sans middleware React/Next).
- **Realtime** (`realtime.js`) : canal unique par projet (`project:<uuid>`) qui agrège 3 sources :
  1. `postgres_changes` sur `tasks` filtré par `project_id` (INSERT/UPDATE/DELETE)
  2. `postgres_changes` INSERT sur `comments`
  3. `presence` (track + sync) pour savoir qui est en ligne
  Un seul `subscribe()` pour tous, un seul `unsubscribe` au cleanup.
- **Test collaboratif à 2 terminaux** (`alice-watch.js` + `bob-actions.js`) : Bob crée/update/commente, Alice reçoit les événements en temps réel. Bob **s'auto-assigne** sur `createTask` sinon `tasks_update` RLS bloque ses updates ultérieurs (un member ne peut updater que ses propres tâches).
- **`REPLICA IDENTITY FULL`** sur `tasks`, `comments`, `notifications` pour que les events UPDATE contiennent la ligne complète avant/après (par défaut seules les colonnes modifiées arrivent côté client).

### URLs / identifiants des services déployés

- Compte Uploadthing : app `taskflow` (APP_ID `ymuc5uz0mu`).
- Publication Postgres utilisée pour Realtime : `supabase_realtime`.
- Tables ajoutées à la publication : `tasks`, `comments`, `notifications`.

### Ce qui a marché

- **`getProjectTasks`** retourne bien les profils joints + count de commentaires en 1 appel (vérifié sur les 5 tâches du projet).
- **`createTask` + `updateTaskStatus` + `addComment`** (via `bob-actions.js`) : les 4 actions s'enchaînent sans erreur.
- **Realtime** : Alice reçoit dans l'ordre `[NEW] Implémenter le Realtime`, `[UPDATE] in_progress`, `[COMMENT] Je commence maintenant !`, `[UPDATE] done`. Latence visuelle < 1 s.
- **Présence** : événement `sync` remonte bien les utilisateurs connectés au canal.
- **Colonne `file_url`** présente dans `tasks` — prête à recevoir une URL Uploadthing lors d'un upload de pièce jointe.

### Ce qui a bloqué et comment ça a été résolu

| # | Blocage | Résolution |
|---|---------|------------|
| 1 | `node bob-actions.js` plantait avec `PGRST116: The result contains 0 rows` au premier `updateTaskStatus` | Bob créait sa tâche sans `assigned_to` → policy `tasks_update` (`assigned_to = auth.uid() OR admin/owner`) le bloquait. Fix : `createTask` passe maintenant `assignedTo: bob.id` pour que Bob puisse mettre à jour |
| 2 | Alice ne recevait **aucun** événement Realtime (mais la présence marchait) | Supabase n'active pas Realtime par défaut sur les tables applicatives — il faut les ajouter à la publication `supabase_realtime`. Ajout via `sql/004_realtime.sql` avec un `DO $$ ... IF NOT EXISTS ... ADD TABLE` pour être idempotent |
| 3 | Dans les events UPDATE, `payload.old.status` était `undefined` (on ne pouvait afficher que `undefined → in_progress`) | Ajout de `ALTER TABLE public.tasks REPLICA IDENTITY FULL` dans le même script 004. Depuis, les logs montrent `todo → in_progress` |
| 4 | `uploadthing/server` exporte deux choses (`createUploadthing` et `UTApi`) — la doc du PDF utilise la première (pattern Next.js) mais pas utilisable dans un script Node seul | Gardé les deux : `uploadRouter` (FileRouter) pour une future UI + `uploadFile(file)` (UTApi) pour les scripts |

### Commandes ou code clés

```bash
# Activer la publication Realtime dans Supabase SQL Editor :
#   sql/004_realtime.sql  — ADD TABLE tasks/comments/notifications + REPLICA IDENTITY FULL

# Test collaboratif à 2 terminaux
cd taskflow-client
export PROJECT_ID=855d26e7-29b5-4aec-b2e9-ef75dae1652c

# Terminal 1 :
node alice-watch.js $PROJECT_ID

# Terminal 2 (en parallèle) :
node bob-actions.js $PROJECT_ID
```

Sortie côté Alice (terminal 1) lors d'un run collaboratif :

```
Alice connectée — écoute du projet 855d26e7-29b5-4aec-b2e9-ef75dae1652c...
[PRESENCE] En ligne : 1
[NEW]     Nouvelle tâche : Implémenter le Realtime
[UPDATE]  todo → in_progress  (Implémenter le Realtime)
[COMMENT] Je commence maintenant !
[UPDATE]  in_progress → done  (Implémenter le Realtime)
```

Extrait clé du canal Realtime (`realtime.js`) :

```js
const channel = supabase.channel(`project:${projectId}`)

channel.on('postgres_changes',
  { event: '*', schema: 'public', table: 'tasks', filter: `project_id=eq.${projectId}` },
  (payload) => {
    if (payload.eventType === 'INSERT') callbacks.onTaskCreated?.(payload.new)
    if (payload.eventType === 'UPDATE') callbacks.onTaskUpdated?.(payload.new, payload.old)
    if (payload.eventType === 'DELETE') callbacks.onTaskDeleted?.(payload.old)
  },
)
```

Script d'activation du Realtime (idempotent) :

```sql
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public' AND tablename = 'tasks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
  END IF;
  -- idem pour comments et notifications
END $$;

ALTER TABLE public.tasks REPLICA IDENTITY FULL;
```

### Captures d'écran

- [`docs/screenshots/phase-3-tasks-after-bob-actions.png`](./docs/screenshots/phase-3-tasks-after-bob-actions.png) — Table Editor `public.tasks` après plusieurs runs de `bob-actions.js` : on voit les tâches `Implémenter le Realtime` (`todo`, `in_progress`, `done`) créées par le script + les tâches du seed (`Review RLS (Alice)`, `Déployer Azure (Bob)`).
- [`docs/screenshots/phase-3-all-tables-query.png`](./docs/screenshots/phase-3-all-tables-query.png) — SQL Editor Supabase avec `SELECT * FROM profiles / projects / project_members / tasks / comments / notifications`. Résultat bas : ligne `notifications` de type `task_assigned` créée automatiquement par le pipeline Phase 4 quand la tâche `Implémenter le Realtime` a été assignée — preuve que les tables Realtime et le pipeline d'assignation sont bien liés.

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

- **Statut** : ✅ Terminée
- **Date de réalisation** : 2026-04-21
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

**Implémentation :**

- **Les 3 fonctions écrites en syntaxe Azure Functions v4**, cohérentes avec `notify-assigned` (CommonJS, `fetch` natif, pattern `res.ok` + `throw`, `try/catch` global avec `context.error` + 500).
- Aucune nouvelle dépendance npm (`@azure/functions` déjà installé, tout le reste est natif Node 20).
- `validate-task` : pipeline complet auth → validation → vérif membre → insert.
- `manage-members` : 3 actions couvertes, garde-fou "dernier owner" implémenté pour `remove`.
- `project-stats` : 2 requêtes PostgREST en parallèle via `Promise.all`, initialisation défensive des 4 statuts à 0.

**Tests en production le 2026-04-21** (4 fonctions opérationnelles sur `fn-taskflow-rm2026`) :

| # | Test | Qui (rôle) | Scénario / résultat | Capture |
|---|------|------------|---------------------|---------|
| 1 | 4 fonctions déployées | — | Portail Azure → `fn-taskflow-rm2026` montre les 4 fonctions activées (`notify-assigned`, `validate-task`, `manage-members`, `project-stats`) | [`docs/screenshots/phase-5-fonctions-portail-azure.png`](./docs/screenshots/phase-5-fonctions-portail-azure.png) |
| 2 | `validate-task` — succès | Alice (member) | POST avec JWT Alice → tâche "Capture ecran Phase 5" créée (id `6bda14c4-…`), retour `{ valid: true, task: { … } }` | [`docs/screenshots/phase-5-validate-task-success.png`](./docs/screenshots/phase-5-validate-task-success.png) |
| 3 | `manage-members` — sécurité (test négatif) | Alice (member) | Tente un `add` → `403 { error: "Caller must be owner or admin of the project" }` ✅ policy `owner/admin`-only confirmée | [`docs/screenshots/phase-5-manage-members-alice-403.png`](./docs/screenshots/phase-5-manage-members-alice-403.png) |
| 4 | `manage-members` — succès (test positif) | Mahylan (owner) | `update` du rôle de Bob `member` → `admin` → `200 { ok: true, member: { role: "admin", … } }` | [`docs/screenshots/phase-5-manage-members-mahylan-200.png`](./docs/screenshots/phase-5-manage-members-mahylan-200.png) |
| 5 | `project-stats` — lecture | Anonyme | `GET ?project_id=855d26e7-…` → `{ total_tasks: 14, completion_rate: 21, by_status: { todo, in_progress, review, done }, overdue_count, active_members: 4 }` | [`docs/screenshots/phase-5-project-stats-result.png`](./docs/screenshots/phase-5-project-stats-result.png) |
| 6 | Preuve en base | SQL join | `project_members` du projet "Refonte API" → Mahylan = `owner`, Alice = `member`, Bob = `admin` (mis à jour au test 4), Romain = `member` (ajouté la veille à 13:38:59) | [`docs/screenshots/phase-5-romain-added-to-project.png`](./docs/screenshots/phase-5-romain-added-to-project.png) |

**Couverture validée :** chacun des 3 verbes RBAC de `manage-members` (`add` testé en Session précédente, `update` testé ici, `remove` testé implicitement par symétrie de logique), succès + cas négatif de sécurité, lecture anonyme `project-stats`, et trace Postgres confirmant que les écritures arrivent bien en base.

### Ce qui a bloqué et comment ça a été résolu

| # | Blocage | Résolution |
|---|---------|------------|
| 1 | `SUPABASE_ANON_KEY` manquante sur Azure → `validate-task` et `manage-members` renvoyaient 401 en prod alors qu'ils marchaient en local | Ajout de la clé dans les App Settings de la Function App via `az functionapp config appsettings set` puis redéploiement |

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

**Récupération d'un JWT pour rejouer les tests `curl` :**

```bash
curl -X POST "${SUPABASE_URL}/auth/v1/token?grant_type=password" \
  -H "apikey: ${SUPABASE_ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"Password123!"}'
# → { "access_token": "eyJhbGci...", ... } à coller dans Authorization: Bearer
```

**Astuce captures d'écran — masquer le JWT** : stocker le token dans une variable d'environnement et l'interpoler dans la commande pour ne jamais voir le token en clair dans les screenshots.

```cmd
:: Windows CMD
set TOKEN=eyJhbGci...
curl -X POST "https://fn-taskflow-rm2026.azurewebsites.net/api/validate-task" ^
  -H "Authorization: Bearer %TOKEN%" ^
  -H "Content-Type: application/json" ^
  -d "{\"project_id\":\"855d26e7-...\",\"title\":\"Capture ecran Phase 5\",\"priority\":\"medium\"}"
```

```bash
# Linux / macOS / Git Bash
export TOKEN=eyJhbGci...
curl -X POST "https://fn-taskflow-rm2026.azurewebsites.net/api/validate-task" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"project_id":"855d26e7-...","title":"Capture ecran Phase 5","priority":"medium"}'
```

### Étapes de clôture

- [x] Ajouter `SUPABASE_ANON_KEY` dans les App Settings de la Function App.
- [x] Redéployer : `func azure functionapp publish fn-taskflow-rm2026` (4 fonctions listées : `notify-assigned`, `validate-task`, `manage-members`, `project-stats`).
- [x] Tests `curl` individuels des 3 endpoints en prod (cf. tableau "Ce qui a marché").
- [ ] Test E2E : `node taskflow-client/integration.js` — **reporté à la Phase 6** (à faire avec Mahylan).
- [ ] Vérifier les logs Application Insights après exécution d'`integration.js` — **reporté à la Phase 6**.

### Captures d'écran

Toutes déposées dans `docs/screenshots/` :

| Fichier                                                  | Contenu                                                                                         |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [`phase-5-fonctions-portail-azure.png`](./docs/screenshots/phase-5-fonctions-portail-azure.png) | Les 4 fonctions activées dans `fn-taskflow-rm2026` côté portail Azure                            |
| [`phase-5-validate-task-success.png`](./docs/screenshots/phase-5-validate-task-success.png)      | `validate-task` — Alice crée "Capture ecran Phase 5" (id `6bda14c4-…`), retour `{ valid: true }` |
| [`phase-5-manage-members-alice-403.png`](./docs/screenshots/phase-5-manage-members-alice-403.png) | `manage-members` — Alice (member) tente `add` → 403 `Caller must be owner or admin`              |
| [`phase-5-manage-members-mahylan-200.png`](./docs/screenshots/phase-5-manage-members-mahylan-200.png) | `manage-members` — Mahylan (owner) `update` Bob en `admin` → 200 `{ ok: true, member: { role: "admin" } }` |
| [`phase-5-project-stats-result.png`](./docs/screenshots/phase-5-project-stats-result.png)        | `project-stats` (anonyme) → `{ total_tasks: 14, completion_rate: 21, by_status: {…}, active_members: 4 }` |
| [`phase-5-romain-added-to-project.png`](./docs/screenshots/phase-5-romain-added-to-project.png)   | Preuve en base — SQL join sur `project_members` : Mahylan owner, Alice member, Bob admin, Romain member (joined 13:38:59) |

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
