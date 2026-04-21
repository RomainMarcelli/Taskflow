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
