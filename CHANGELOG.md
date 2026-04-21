# Changelog

Suivi des versions successives du projet. Format : [date] — changements.

## [0.5.0] — Phase 5 : Logique métier serverless

> **✅ Phase testée en production le 2026-04-21** — 4 fonctions opérationnelles sur `fn-taskflow-rm2026` (`notify-assigned`, `validate-task`, `manage-members`, `project-stats`). 6 captures de validation déposées dans `docs/screenshots/` (cf. `JOURNAL.md` Phase 5).

### Ajouté

- `src/functions/validate-task.js` : `POST /api/validate-task` — valide un payload (`title` 3-200 chars, `priority` ∈ `{low,medium,high,urgent}`, `due_date` future si présent), vérifie le JWT Supabase, vérifie l'appartenance au projet via `project_members`, insère la tâche via `service_role`. Retour `{ valid: true, task }` (201) ou `{ valid: false, errors: [...] }` (400).
- `src/functions/manage-members.js` : `POST /api/manage-members` — actions `add` / `remove` / `update` sur `project_members`. JWT requis, caller doit être `owner` ou `admin`. Refus de supprimer le dernier `owner`. Retour `{ ok: true, member }`.
- `src/functions/project-stats.js` : `GET /api/project-stats?project_id=...` — anonyme (choix assumé, cf. `JOURNAL.md`). Calcule `total_tasks`, `completion_rate`, `by_status`, `overdue_count`, `active_members` via deux requêtes PostgREST en parallèle.
- Pattern de robustesse commun : vérification `res.ok` systématique, `throw` avec status + extrait du body, `try/catch` global qui log via `context.error` et retourne 500 propre.
- App Setting `SUPABASE_ANON_KEY` ajoutée sur la Function App (requise par `validate-task` et `manage-members` pour appeler `/auth/v1/user`).

### Tests en production validés (6 captures)

- 4 fonctions activées dans le portail Azure de `fn-taskflow-rm2026`.
- `validate-task` (Alice, member) : tâche "Capture ecran Phase 5" créée (id `6bda14c4-…`), retour `{ valid: true, task: {…} }`.
- `manage-members` (Alice, member) — test négatif : `add` → 403 `Caller must be owner or admin of the project`.
- `manage-members` (Mahylan, owner) — test positif : `update` Bob `member` → `admin` → 200 `{ ok: true, member: { role: "admin" } }`.
- `project-stats` (anonyme) → `{ total_tasks: 14, completion_rate: 21, by_status: {…}, active_members: 4 }`.
- Preuve en base : SQL join sur `project_members` confirme Mahylan owner, Alice member, Bob admin, Romain member (joined 13:38:59).

## [0.4.0] — Phase 4 : Notifications email (Azure Functions)

### Ajouté

- `src/functions/notify-assigned.js` : fonction HTTP (Azure Functions v4, Node 20) déclenchée par un Database Webhook Supabase sur `UPDATE` de `tasks`. Envoie un email via Resend à l'assigné et insère une ligne dans `notifications`.
- Provisionnement Azure : Resource Group `rg-taskflow`, Storage Account `stgtaskflowrm2026`, Function App `fn-taskflow-rm2026` (région `swedencentral`).
- Configuration des App Settings sur la Function App (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `RESEND_API_KEY`).
- Déploiement initial via `func azure functionapp publish fn-taskflow-rm2026`.
- Database Webhook Supabase pointant sur `https://fn-taskflow-rm2026.azurewebsites.net/api/notify-assigned`.
- Documentation : `README.md`, `JOURNAL.md`, `CHANGELOG.md`, `CLAUDE_CODE_LOG.md`, `.env.example`, dossiers `docs/` et `docs/screenshots/`.

### Corrigé

- `notify-assigned` : vérification du status HTTP dans `getUserInfo` après l'appel à l'API Supabase admin users (lève une erreur explicite avec status + extrait du body en cas d'échec).
- `notify-assigned` : vérification du status HTTP dans `getUserInfo` après l'appel à l'API Supabase profiles.
- `notify-assigned` : vérification du status HTTP dans `insertNotification` (l'insert pouvait précédemment échouer silencieusement, la fonction renvoyant `{ ok: true }` même en cas d'échec).
- `notify-assigned` : sécurisation du destructuring du profil quand la réponse Supabase n'est pas un tableau (cas erreur API = objet, qui faisait planter `const [profile] = ...`).

## [0.3.0] — Phase 3 : CRUD, uploads & temps réel

- `tasks.js` : `getProjectTasks`, `createTask`, `updateTaskStatus`, `assignTask`, `addComment`, `deleteTask`, `getTask`.
- `upload.js` : Uploadthing FileRouter + helper `uploadFile` côté Node.
- `realtime.js` : `subscribeToProject` (tasks, comments, présence).
- Scripts de test : `alice-watch.js`, `bob-actions.js` (Bob s'auto-assigne pour pouvoir passer tasks_update RLS).
- `sql/004_realtime.sql` : active `tasks`/`comments`/`notifications` dans la publication Realtime + `REPLICA IDENTITY FULL`.
- Scripts utilitaires : `setup-users.js`, `seed-members.js`, `inspect-db.js`, `debug-rls.js`.

## [0.2.0] — Phase 2 : Auth & RLS

- `client.js` : clients `supabase` (anon) et `supabaseAdmin` (service role).
- `auth.js` : `signUp`, `signIn`, `signOut`.
- RLS activée sur les 6 tables (policies dans `sql/002_rls.sql`).
- `test-rls.js` : vérifie l'isolation entre comptes.

## [0.1.0] — Phase 1 : Setup & schéma

- Projet Supabase créé, binôme invité.
- 6 tables (`profiles`, `projects`, `project_members`, `tasks`, `comments`, `notifications`).
- Trigger `tasks.updated_at`.
- Seed : 2 utilisateurs + 1 projet + 3 tâches.
