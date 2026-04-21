# Changelog

Suivi des versions successives du projet. Format : [date] — changements.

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
