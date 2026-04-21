-- =============================================================
-- TaskFlow — Phase 1 : schéma de base de données (idempotent)
-- Peut être exécuté plusieurs fois sans erreur.
-- =============================================================

-- Profils utilisateurs (étend auth.users de Supabase)
CREATE TABLE IF NOT EXISTS profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username    TEXT UNIQUE NOT NULL,
  full_name   TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- Projets
CREATE TABLE IF NOT EXISTS projects (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  owner_id    UUID REFERENCES profiles(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- Membres d'un projet (relation N-N)
CREATE TABLE IF NOT EXISTS project_members (
  project_id  UUID REFERENCES projects(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES profiles(id) ON DELETE CASCADE,
  role        TEXT CHECK (role IN ('owner','admin','member')) DEFAULT 'member',
  joined_at   TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

-- Tâches
CREATE TABLE IF NOT EXISTS tasks (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id   UUID REFERENCES projects(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  description  TEXT,
  status       TEXT CHECK (status IN ('todo','in_progress','review','done')) DEFAULT 'todo',
  priority     TEXT CHECK (priority IN ('low','medium','high','urgent')) DEFAULT 'medium',
  assigned_to  UUID REFERENCES profiles(id),
  due_date     DATE,
  file_url     TEXT,
  file_name    TEXT,
  created_by   UUID REFERENCES profiles(id),
  created_at   TIMESTAMPTZ DEFAULT now(),
  updated_at   TIMESTAMPTZ DEFAULT now()
);

-- Commentaires
CREATE TABLE IF NOT EXISTS comments (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  task_id    UUID REFERENCES tasks(id) ON DELETE CASCADE,
  author_id  UUID REFERENCES profiles(id) ON DELETE CASCADE,
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID REFERENCES profiles(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  read       BOOLEAN DEFAULT false,
  metadata   JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Trigger : updated_at automatique sur tasks
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tasks_updated_at ON tasks;
CREATE TRIGGER tasks_updated_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
-- =============================================================
-- TaskFlow — Phase 2 : Row Level Security (idempotent, sans récursion)
-- =============================================================
-- Les fonctions SECURITY DEFINER ci-dessous bypassent RLS pour
-- éviter la récursion infinie sur project_members (bug classique
-- lorsqu'une policy fait une sous-requête sur la même table).
-- =============================================================

-- --- Helpers SECURITY DEFINER ------------------------------
CREATE OR REPLACE FUNCTION public.my_project_ids()
RETURNS TABLE(project_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT pm.project_id FROM project_members pm WHERE pm.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.my_project_role(p_project_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT role FROM project_members
  WHERE project_id = p_project_id AND user_id = auth.uid()
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.my_project_ids()              TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_project_role(uuid)         TO anon, authenticated;

-- --- Activation RLS ----------------------------------------
ALTER TABLE profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects         ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks            ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications    ENABLE ROW LEVEL SECURITY;

-- --- Profiles ----------------------------------------------
DROP POLICY IF EXISTS "profiles_read"   ON profiles;
DROP POLICY IF EXISTS "profiles_update" ON profiles;
DROP POLICY IF EXISTS "profiles_insert" ON profiles;
CREATE POLICY "profiles_read"   ON profiles FOR SELECT USING (true);
CREATE POLICY "profiles_update" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "profiles_insert" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- --- Projects ----------------------------------------------
DROP POLICY IF EXISTS "projects_read"   ON projects;
DROP POLICY IF EXISTS "projects_update" ON projects;
DROP POLICY IF EXISTS "projects_insert" ON projects;
CREATE POLICY "projects_read" ON projects FOR SELECT
  USING (id IN (SELECT project_id FROM public.my_project_ids()));
CREATE POLICY "projects_update" ON projects FOR UPDATE
  USING (owner_id = auth.uid());
CREATE POLICY "projects_insert" ON projects FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- --- Project members ---------------------------------------
DROP POLICY IF EXISTS "members_read"   ON project_members;
DROP POLICY IF EXISTS "members_insert" ON project_members;
DROP POLICY IF EXISTS "members_delete" ON project_members;
CREATE POLICY "members_read" ON project_members FOR SELECT
  USING (
    user_id = auth.uid()
    OR project_id IN (SELECT project_id FROM public.my_project_ids())
  );
CREATE POLICY "members_insert" ON project_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    OR public.my_project_role(project_id) IN ('admin','owner')
  );
CREATE POLICY "members_delete" ON project_members FOR DELETE
  USING (public.my_project_role(project_id) IN ('admin','owner'));

-- --- Tasks -------------------------------------------------
DROP POLICY IF EXISTS "tasks_read"   ON tasks;
DROP POLICY IF EXISTS "tasks_insert" ON tasks;
DROP POLICY IF EXISTS "tasks_update" ON tasks;
DROP POLICY IF EXISTS "tasks_delete" ON tasks;
CREATE POLICY "tasks_read" ON tasks FOR SELECT
  USING (project_id IN (SELECT project_id FROM public.my_project_ids()));
CREATE POLICY "tasks_insert" ON tasks FOR INSERT
  WITH CHECK (project_id IN (SELECT project_id FROM public.my_project_ids()));
CREATE POLICY "tasks_update" ON tasks FOR UPDATE
  USING (
    assigned_to = auth.uid()
    OR public.my_project_role(project_id) IN ('admin','owner')
  );
CREATE POLICY "tasks_delete" ON tasks FOR DELETE
  USING (public.my_project_role(project_id) IN ('admin','owner'));

-- --- Comments ----------------------------------------------
DROP POLICY IF EXISTS "comments_read"   ON comments;
DROP POLICY IF EXISTS "comments_insert" ON comments;
CREATE POLICY "comments_read" ON comments FOR SELECT
  USING (task_id IN (
    SELECT id FROM tasks WHERE project_id IN (SELECT project_id FROM public.my_project_ids())
  ));
CREATE POLICY "comments_insert" ON comments FOR INSERT
  WITH CHECK (author_id = auth.uid());

-- --- Notifications -----------------------------------------
DROP POLICY IF EXISTS "notifs_read"   ON notifications;
DROP POLICY IF EXISTS "notifs_update" ON notifications;
CREATE POLICY "notifs_read"   ON notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "notifs_update" ON notifications FOR UPDATE USING (user_id = auth.uid());
-- =============================================================
-- TaskFlow — Phase 1 : données de test
-- =============================================================
-- Prérequis : créer 2 comptes via Supabase → Authentication → Add User :
--   - alice@example.com
--   - bob@example.com
-- (cocher "Auto Confirm User" pour qu'ils soient utilisables tout de suite)
--
-- Ce script lit leurs UUIDs directement dans auth.users → aucune copie à faire.
-- =============================================================

-- 1. Profils
INSERT INTO profiles (id, username, full_name)
SELECT id, 'alice', 'Alice Martin' FROM auth.users WHERE email = 'alice@example.com'
UNION ALL
SELECT id, 'bob',   'Bob Dupont'   FROM auth.users WHERE email = 'bob@example.com'
ON CONFLICT (id) DO NOTHING;

-- 2. Projet (owner : Alice)
INSERT INTO projects (name, description, owner_id)
SELECT 'Refonte API', 'Migration vers serverless', id
FROM auth.users WHERE email = 'alice@example.com'
ON CONFLICT DO NOTHING;

-- 3. Membres du projet
WITH proj AS (SELECT id FROM projects WHERE name = 'Refonte API' LIMIT 1),
     alice AS (SELECT id FROM auth.users WHERE email = 'alice@example.com'),
     bob   AS (SELECT id FROM auth.users WHERE email = 'bob@example.com')
INSERT INTO project_members (project_id, user_id, role)
SELECT proj.id, alice.id, 'owner'  FROM proj, alice
UNION ALL
SELECT proj.id, bob.id,   'member' FROM proj, bob
ON CONFLICT DO NOTHING;

-- 4. Tâches de démonstration
WITH proj AS (SELECT id FROM projects WHERE name = 'Refonte API' LIMIT 1),
     alice AS (SELECT id FROM auth.users WHERE email = 'alice@example.com'),
     bob   AS (SELECT id FROM auth.users WHERE email = 'bob@example.com')
INSERT INTO tasks (project_id, title, status, priority, assigned_to, created_by)
SELECT proj.id, 'Configurer Supabase', 'done',        'high',   alice.id, alice.id FROM proj, alice
UNION ALL
SELECT proj.id, 'Implémenter RLS',      'in_progress', 'high',   alice.id, alice.id FROM proj, alice
UNION ALL
SELECT proj.id, 'Connecter Azure',      'todo',        'medium', bob.id,   alice.id FROM proj, alice, bob;

-- =============================================================
-- Vérifications rapides :
--   SELECT username, full_name FROM profiles;            -- 2 lignes
--   SELECT name, owner_id FROM projects;                  -- 1 ligne
--   SELECT title, status, assigned_to FROM tasks;         -- 3 lignes
-- =============================================================
