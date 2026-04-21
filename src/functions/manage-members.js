const { app } = require('@azure/functions')

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY

const VALID_ACTIONS = ['add', 'remove', 'update']
const VALID_ROLES = ['owner', 'admin', 'member']
const ADMIN_ROLES = ['owner', 'admin']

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

async function getMemberRole(userId, projectId) {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/project_members?project_id=eq.${projectId}&user_id=eq.${userId}&select=role`,
    {
      headers: {
        apikey: SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      },
    }
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Supabase member role lookup failed (${res.status}): ${errText.slice(0, 200)}`)
  }
  const rows = await res.json()
  return Array.isArray(rows) && rows.length > 0 ? rows[0].role : null
}

async function countOwners(projectId) {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/project_members?project_id=eq.${projectId}&role=eq.owner&select=user_id`,
    {
      headers: {
        apikey: SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      },
    }
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Supabase owner count failed (${res.status}): ${errText.slice(0, 200)}`)
  }
  const rows = await res.json()
  return Array.isArray(rows) ? rows.length : 0
}

app.http('manage-members', {
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    try {
      const authHeader = request.headers.get('authorization')
      if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
        return { status: 401, jsonBody: { error: 'Missing or invalid Authorization header' } }
      }
      const token = authHeader.slice(7).trim()

      const caller = await getUserFromToken(token)
      if (!caller || !caller.id) {
        return { status: 401, jsonBody: { error: 'Invalid or expired token' } }
      }

      const body = await request.json().catch(() => null)
      if (!body || typeof body !== 'object') {
        return { status: 400, jsonBody: { error: 'body must be a JSON object' } }
      }

      const { action, project_id, target_user_id, role } = body

      if (!VALID_ACTIONS.includes(action)) {
        return { status: 400, jsonBody: { error: `action must be one of: ${VALID_ACTIONS.join(', ')}` } }
      }
      if (!project_id || !target_user_id) {
        return { status: 400, jsonBody: { error: 'project_id and target_user_id are required' } }
      }
      if ((action === 'add' || action === 'update') && !VALID_ROLES.includes(role)) {
        return { status: 400, jsonBody: { error: `role must be one of: ${VALID_ROLES.join(', ')}` } }
      }

      const callerRole = await getMemberRole(caller.id, project_id)
      if (!callerRole || !ADMIN_ROLES.includes(callerRole)) {
        return { status: 403, jsonBody: { error: 'Caller must be owner or admin of the project' } }
      }

      if (action === 'add') {
        const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/project_members`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_SERVICE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify({ project_id, user_id: target_user_id, role }),
        })
        if (insertRes.status === 409) {
          return { status: 409, jsonBody: { error: 'User is already a member of this project' } }
        }
        if (!insertRes.ok) {
          const errText = await insertRes.text()
          throw new Error(`Supabase project_members insert failed (${insertRes.status}): ${errText.slice(0, 200)}`)
        }
        const inserted = await insertRes.json()
        const member = Array.isArray(inserted) ? inserted[0] : inserted
        return { status: 200, jsonBody: { ok: true, member } }
      }

      if (action === 'remove') {
        const targetRole = await getMemberRole(target_user_id, project_id)
        if (targetRole === 'owner') {
          const ownerCount = await countOwners(project_id)
          if (ownerCount <= 1) {
            return { status: 403, jsonBody: { error: 'Cannot remove the last owner of the project' } }
          }
        }
        const deleteRes = await fetch(
          `${SUPABASE_URL}/rest/v1/project_members?project_id=eq.${project_id}&user_id=eq.${target_user_id}`,
          {
            method: 'DELETE',
            headers: {
              apikey: SUPABASE_SERVICE_KEY,
              Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
              Prefer: 'return=representation',
            },
          }
        )
        if (!deleteRes.ok) {
          const errText = await deleteRes.text()
          throw new Error(`Supabase project_members delete failed (${deleteRes.status}): ${errText.slice(0, 200)}`)
        }
        const deleted = await deleteRes.json()
        const member = Array.isArray(deleted) ? deleted[0] : deleted
        return { status: 200, jsonBody: { ok: true, member } }
      }

      // action === 'update'
      const updateRes = await fetch(
        `${SUPABASE_URL}/rest/v1/project_members?project_id=eq.${project_id}&user_id=eq.${target_user_id}`,
        {
          method: 'PATCH',
          headers: {
            apikey: SUPABASE_SERVICE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify({ role }),
        }
      )
      if (!updateRes.ok) {
        const errText = await updateRes.text()
        throw new Error(`Supabase project_members update failed (${updateRes.status}): ${errText.slice(0, 200)}`)
      }
      const updated = await updateRes.json()
      const member = Array.isArray(updated) ? updated[0] : updated
      return { status: 200, jsonBody: { ok: true, member } }
    } catch (err) {
      context.error(err.message)
      return { status: 500, jsonBody: { error: err.message } }
    }
  },
})
