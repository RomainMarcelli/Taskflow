# Journal de bord

Suivi partagé du binôme pendant le TP. Chaque entrée : date, auteur, ce qui a été fait, blocages éventuels.

## 2026-04-21

### Setup initial

- **Mahylan** — projet Supabase créé (région West EU), binôme invité via Settings → Team.
- **Binôme** — compte Azure for Students activé, Resource Group `rg-taskflow` créé.
- **Mahylan** — compte Uploadthing créé, app `taskflow`, clés ajoutées au `.env`.

### Phase 1 — Base de données

- Schéma SQL exécuté (`taskflow-client/sql/001_schema.sql`).
- 6 tables présentes : `profiles`, `projects`, `project_members`, `tasks`, `comments`, `notifications`.
- Trigger `update_updated_at` vérifié.
- 2 comptes de test créés via Authentication → Add User (alice, bob).
- Seed exécuté (`003_seed.sql`), 3 tâches insérées dans le projet « Refonte API ».

### Phase 2 — Authentification & RLS

- Policies RLS activées (`002_rls.sql`).
- **Bug rencontré** : `42P17: infinite recursion detected in policy for relation "project_members"` — la version du PDF fait une sous-requête sur `project_members` dans son propre policy. Contournée en limitant `members_read` à `user_id = auth.uid()` (les autres policies peuvent alors faire leur sous-requête sans déclencher de récursion).
- `test-rls.js` passe : sans auth → 0 ligne. Alice connectée → voit 5 tâches. Update de la tâche de Bob → 0 row modifiée (RLS bloque silencieusement).

### Phase 3 — CRUD, uploads, temps réel

- `tasks.js`, `upload.js`, `realtime.js` écrits.
- **Gotcha** : Supabase n'active pas Realtime par défaut sur les tables — il faut les ajouter à la publication `supabase_realtime` (`sql/004_realtime.sql`). Sans ça, aucun event n'arrive côté client.
- `REPLICA IDENTITY FULL` sur `tasks` pour recevoir les anciennes valeurs dans les events UPDATE.
- Test à 2 terminaux : Alice voit en temps réel les INSERT/UPDATE de Bob + son commentaire.

### Phase 4 — Notifications email *(binôme)*

- _À compléter par le binôme._

### Phase 5 — Logique métier *(binôme)*

- _À compléter par le binôme._

### Phase 6 — Intégration finale

- `integration.js` tourne sans erreur.
- 6 événements Realtime reçus côté Alice (2 × 3 tâches).
- Notifications insérées pour Bob.
