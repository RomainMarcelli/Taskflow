const { app } = require('@azure/functions')

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY

const STATUSES = ['todo', 'in_progress', 'review', 'done']

app.http('project-stats', {
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    try {
      const projectId = new URL(request.url).searchParams.get('project_id')
      if (!projectId) {
        return { status: 400, jsonBody: { error: 'project_id query parameter is required' } }
      }

      const headers = {
        apikey: SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      }

      const [tasksRes, membersRes] = await Promise.all([
        fetch(
          `${SUPABASE_URL}/rest/v1/tasks?project_id=eq.${projectId}&select=status,due_date`,
          { headers }
        ),
        fetch(
          `${SUPABASE_URL}/rest/v1/project_members?project_id=eq.${projectId}&select=user_id`,
          { headers }
        ),
      ])

      if (!tasksRes.ok) {
        const errText = await tasksRes.text()
        throw new Error(`Supabase tasks fetch failed (${tasksRes.status}): ${errText.slice(0, 200)}`)
      }
      if (!membersRes.ok) {
        const errText = await membersRes.text()
        throw new Error(`Supabase project_members fetch failed (${membersRes.status}): ${errText.slice(0, 200)}`)
      }

      const tasks = await tasksRes.json()
      const members = await membersRes.json()

      const total_tasks = tasks.length
      const by_status = STATUSES.reduce((acc, s) => ({ ...acc, [s]: 0 }), {})
      for (const t of tasks) {
        if (by_status[t.status] !== undefined) by_status[t.status]++
      }
      const completion_rate =
        total_tasks === 0 ? 0 : Math.round((by_status.done / total_tasks) * 100)

      const today = new Date().toISOString().slice(0, 10)
      const overdue_count = tasks.filter(
        (t) => t.due_date && t.due_date < today && t.status !== 'done'
      ).length

      const active_members = members.length

      return {
        status: 200,
        jsonBody: { total_tasks, completion_rate, by_status, overdue_count, active_members },
      }
    } catch (err) {
      context.error(err.message)
      return { status: 500, jsonBody: { error: err.message } }
    }
  },
})
