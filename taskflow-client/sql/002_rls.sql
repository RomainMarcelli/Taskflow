-- =============================================================
-- TaskFlow — Phase 2 : Row Level Security (idempotent, sans récursion)
-- =============================================================
-- Astuce anti-récursion : la policy "members_read" ne référence
-- PAS project_members dans sa condition — elle se limite à
-- user_id = auth.uid(). Les autres policies peuvent faire une
-- sous-requête sur project_members filtrée par user_id = auth.uid(),
-- qui passe le members_read policy trivialement.
-- =============================================================

-- --- Activation RLS ----------------------------------------
ALTER TABLE profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects         ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks            ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications    ENABLE ROW LEVEL SECURITY;

-- --- Nettoyage des policies existantes ---------------------
DROP POLICY IF EXISTS "profiles_read"   ON profiles;
DROP POLICY IF EXISTS "profiles_update" ON profiles;
DROP POLICY IF EXISTS "profiles_insert" ON profiles;
DROP POLICY IF EXISTS "projects_read"   ON projects;
DROP POLICY IF EXISTS "projects_update" ON projects;
DROP POLICY IF EXISTS "projects_insert" ON projects;
DROP POLICY IF EXISTS "members_read"    ON project_members;
DROP POLICY IF EXISTS "members_insert"  ON project_members;
DROP POLICY IF EXISTS "members_delete"  ON project_members;
DROP POLICY IF EXISTS "tasks_read"      ON tasks;
DROP POLICY IF EXISTS "tasks_insert"    ON tasks;
DROP POLICY IF EXISTS "tasks_update"    ON tasks;
DROP POLICY IF EXISTS "tasks_delete"    ON tasks;
DROP POLICY IF EXISTS "comments_read"   ON comments;
DROP POLICY IF EXISTS "comments_insert" ON comments;
DROP POLICY IF EXISTS "notifs_read"     ON notifications;
DROP POLICY IF EXISTS "notifs_update"   ON notifications;

-- --- Profiles ----------------------------------------------
CREATE POLICY "profiles_read"   ON profiles FOR SELECT USING (true);
CREATE POLICY "profiles_update" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "profiles_insert" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- --- Project members (policies simples, non-récursives) ----
-- Un user ne voit que SES propres rows dans project_members.
-- (UX : pour lister tous les membres d'un projet, passer par une
--  vue ou un endpoint serveur — hors scope du TP.)
CREATE POLICY "members_read" ON project_members FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "members_insert" ON project_members FOR INSERT
  WITH CHECK (user_id = auth.uid());
-- NB : l'ajout d'autres membres par un admin passe par les Azure
-- Functions (service_role), donc pas besoin de policy compliquée ici.

CREATE POLICY "members_delete" ON project_members FOR DELETE
  USING (user_id = auth.uid());

-- --- Projects ----------------------------------------------
CREATE POLICY "projects_read" ON projects FOR SELECT
  USING (id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "projects_update" ON projects FOR UPDATE
  USING (owner_id = auth.uid());
CREATE POLICY "projects_insert" ON projects FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- --- Tasks -------------------------------------------------
CREATE POLICY "tasks_read" ON tasks FOR SELECT
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "tasks_insert" ON tasks FOR INSERT
  WITH CHECK (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "tasks_update" ON tasks FOR UPDATE
  USING (
    assigned_to = auth.uid()
    OR EXISTS (
      SELECT 1 FROM project_members
      WHERE project_id = tasks.project_id
        AND user_id = auth.uid()
        AND role IN ('admin','owner')
    )
  );
CREATE POLICY "tasks_delete" ON tasks FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM project_members
    WHERE project_id = tasks.project_id AND user_id = auth.uid() AND role IN ('admin','owner')
  ));

-- --- Comments ----------------------------------------------
CREATE POLICY "comments_read" ON comments FOR SELECT
  USING (task_id IN (
    SELECT id FROM tasks WHERE project_id IN
      (SELECT project_id FROM project_members WHERE user_id = auth.uid())
  ));
CREATE POLICY "comments_insert" ON comments FOR INSERT
  WITH CHECK (author_id = auth.uid());

-- --- Notifications -----------------------------------------
CREATE POLICY "notifs_read"   ON notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "notifs_update" ON notifications FOR UPDATE USING (user_id = auth.uid());

-- Nettoyage des éventuelles fonctions laissées par une version antérieure
DROP FUNCTION IF EXISTS public.my_project_ids();
DROP FUNCTION IF EXISTS public.my_project_role(uuid);
