const { app } = require('@azure/functions')

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY

const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent']

async function getUserFromToken(token) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
    },
  })
  if (!res.ok) return null
  return res.json()
}

async function isProjectMember(userId, projectId) {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/project_members?project_id=eq.${projectId}&user_id=eq.${userId}&select=user_id`,
    {
      headers: {
        apikey: SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      },
    }
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Supabase project_members lookup failed (${res.status}): ${errText.slice(0, 200)}`)
  }
  const rows = await res.json()
  return Array.isArray(rows) && rows.length > 0
}

function validatePayload(body) {
  const errors = []
  if (!body || typeof body !== 'object') return ['body must be a JSON object']

  const { title, priority, project_id, due_date } = body

  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 200) {
    errors.push('title must be a string between 3 and 200 characters')
  }
  if (!VALID_PRIORITIES.includes(priority)) {
    errors.push(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`)
  }
  if (typeof project_id !== 'string' || project_id.length === 0) {
    errors.push('project_id is required')
  }
  if (due_date !== undefined && due_date !== null) {
    const d = new Date(due_date)
    if (isNaN(d.getTime())) {
      errors.push('due_date must be a valid ISO date')
    } else if (d.getTime() < Date.now()) {
      errors.push('due_date must be in the future')
    }
  }
  return errors
}

app.http('validate-task', {
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    try {
      const authHeader = request.headers.get('authorization')
      if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
        return { status: 401, jsonBody: { error: 'Missing or invalid Authorization header' } }
      }
      const token = authHeader.slice(7).trim()

      const user = await getUserFromToken(token)
      if (!user || !user.id) {
        return { status: 401, jsonBody: { error: 'Invalid or expired token' } }
      }

      const body = await request.json().catch(() => null)
      const errors = validatePayload(body)
      if (errors.length > 0) {
        return { status: 400, jsonBody: { valid: false, errors } }
      }

      const isMember = await isProjectMember(user.id, body.project_id)
      if (!isMember) {
        return { status: 403, jsonBody: { error: 'User is not a member of the project' } }
      }

      const insertBody = {
        project_id: body.project_id,
        title: body.title.trim(),
        priority: body.priority,
        status: 'todo',
        created_by: user.id,
      }
      if (typeof body.description === 'string') insertBody.description = body.description
      if (body.due_date) insertBody.due_date = body.due_date

      const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/tasks`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_SERVICE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(insertBody),
      })
      if (!insertRes.ok) {
        const errText = await insertRes.text()
        throw new Error(`Supabase tasks insert failed (${insertRes.status}): ${errText.slice(0, 200)}`)
      }
      const inserted = await insertRes.json()
      const task = Array.isArray(inserted) ? inserted[0] : inserted

      return { status: 201, jsonBody: { valid: true, task } }
    } catch (err) {
      context.error(err.message)
      return { status: 500, jsonBody: { error: err.message } }
    }
  },
})
