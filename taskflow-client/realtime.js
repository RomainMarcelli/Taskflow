import { supabase } from './client.js'

/**
 * S'abonne aux changements temps réel sur un projet :
 *   - INSERT / UPDATE / DELETE sur tasks
 *   - INSERT sur comments
 *   - présence des utilisateurs connectés
 *
 * Retourne une fonction de désabonnement.
 */
export function subscribeToProject(projectId, callbacks = {}) {
  const channel = supabase.channel(`project:${projectId}`)

  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'tasks', filter: `project_id=eq.${projectId}` },
    (payload) => {
      if (payload.eventType === 'INSERT') callbacks.onTaskCreated?.(payload.new)
      if (payload.eventType === 'UPDATE') callbacks.onTaskUpdated?.(payload.new, payload.old)
      if (payload.eventType === 'DELETE') callbacks.onTaskDeleted?.(payload.old)
    },
  )

  // Les commentaires n'ont pas de project_id direct — on filtre côté client
  // après avoir récupéré la tâche parente (ou on assume que l'app filtre).
  channel.on(
    'postgres_changes',
    { event: 'INSERT', schema: 'public', table: 'comments' },
    (payload) => callbacks.onCommentAdded?.(payload.new),
  )

  // Présence : qui est connecté sur ce projet
  channel.on('presence', { event: 'sync' }, () => {
    const users = Object.values(channel.presenceState()).flat()
    callbacks.onPresenceChange?.(users)
  })

  channel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      const { data: { user } } = await supabase.auth.getUser()
      await channel.track({
        username: user?.email ?? 'anon',
        user_id:  user?.id,
        online_at: new Date().toISOString(),
      })
    }
  })

  return () => supabase.removeChannel(channel)
}
