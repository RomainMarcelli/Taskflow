const { app } = require('@azure/functions')
const { Resend } = require('resend')

const resend = new Resend(process.env.RESEND_API_KEY)
const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY

async function getUserInfo(userId) {
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
  })
  if (!userRes.ok) {
    const errText = await userRes.text()
    throw new Error(`Supabase admin users API failed (${userRes.status}): ${errText.slice(0, 200)}`)
  }
  const user = await userRes.json()

  const profileRes = await fetch(
    `${SUPABASE_URL}/rest/v1/profiles?id=eq.${userId}&select=username,full_name`,
    { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
  )
  if (!profileRes.ok) {
    const errText = await profileRes.text()
    throw new Error(`Supabase profiles API failed (${profileRes.status}): ${errText.slice(0, 200)}`)
  }
  const profileData = await profileRes.json()
  const profile = Array.isArray(profileData) ? profileData[0] : null

  return { email: user.email, ...profile }
}

async function insertNotification(userId, type, title, body, metadata) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/notifications`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ user_id: userId, type, title, body, metadata }),
  })
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Supabase notifications insert failed (${res.status}): ${errText.slice(0, 200)}`)
  }
}

app.http('notify-assigned', {
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    const payload = await request.json().catch(() => null)

    // Supabase envoie différents types d'événements, on ne traite que les UPDATE
    if (!payload || payload.type !== 'UPDATE') {
      return { status: 200, body: 'ignored' }
    }

    const { record, old_record } = payload
    const newAssignee = record?.assigned_to
    const oldAssignee = old_record?.assigned_to

    // On envoie un email uniquement si l'assignation a vraiment changé
    if (!newAssignee || newAssignee === oldAssignee) {
      return { status: 200, body: 'no new assignment' }
    }

    try {
      const assignee = await getUserInfo(newAssignee)

      await resend.emails.send({
        from: 'TaskFlow <notifications@resend.dev>',
        to: [assignee.email],
        subject: `[TaskFlow] Nouvelle tâche : ${record.title}`,
        html: `<h2>Bonjour ${assignee.full_name ?? assignee.username},</h2>
               <p>Tâche assignée : <strong>${record.title}</strong></p>
               <p>Priorité : ${record.priority}</p>`,
      })

      await insertNotification(
        newAssignee,
        'task_assigned',
        `Nouvelle tâche : ${record.title}`,
        `Priorité ${record.priority}`,
        { task_id: record.id, project_id: record.project_id }
      )

      return { status: 200, jsonBody: { ok: true } }
    } catch (err) {
      context.error(err.message)
      return { status: 500, jsonBody: { error: err.message } }
    }
  }
})