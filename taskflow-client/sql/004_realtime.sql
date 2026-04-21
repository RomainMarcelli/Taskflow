-- =============================================================
-- TaskFlow — Phase 3 : activation du Realtime
-- =============================================================
-- Supabase n'active PAS Realtime par défaut sur les tables — il faut
-- les ajouter à la publication `supabase_realtime`.
-- Ce script est idempotent (check avant ADD).
-- =============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public' AND tablename = 'tasks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public' AND tablename = 'comments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.comments;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

-- REPLICA IDENTITY FULL : sans ça, les events UPDATE ne contiennent QUE
-- les colonnes modifiées côté `old`. Avec FULL, on reçoit la ligne complète
-- avant/après — utile pour les diffs "todo → in_progress".
ALTER TABLE public.tasks        REPLICA IDENTITY FULL;
ALTER TABLE public.comments     REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

-- Vérification :
-- SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
