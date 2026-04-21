// Complète le seed : ajoute alice/bob dans profiles + project_members + 2 tâches de test.
// Idempotent (utilise upsert / ON CONFLICT).
import 'dotenv/config'
import { supabaseAdmin } from './client.js'

// 1. Récupérer les UUIDs alice et bob dans auth.users
const { data: authList } = await supabaseAdmin.auth.admin.listUsers()
const alice = authList.users.find((u) => u.email === 'alice@example.com')
const bob   = authList.users.find((u) => u.email === 'bob@example.com')
if (!alice || !bob) throw new Error('alice ou bob manquant dans auth.users — relance setup-users.js')

// 2. Upsert profiles
await supabaseAdmin.from('profiles').upsert([
  { id: alice.id, username: 'alice', full_name: 'Alice Martin' },
  { id: bob.id,   username: 'bob',   full_name: 'Bob Dupont'   },
], { onConflict: 'id' })

// 3. Récupérer le projet "Refonte API"
const { data: project } = await supabaseAdmin
  .from('projects').select('id').eq('name', 'Refonte API').single()
if (!project) throw new Error('Projet "Refonte API" introuvable')

// 4. Ajouter alice et bob comme membres + l'owner existant
const { data: existingOwner } = await supabaseAdmin
  .from('projects').select('owner_id').eq('id', project.id).single()

const members = [
  { project_id: project.id, user_id: existingOwner.owner_id, role: 'owner' },
  { project_id: project.id, user_id: alice.id, role: 'admin'  },
  { project_id: project.id, user_id: bob.id,   role: 'member' },
]
const { error: mErr } = await supabaseAdmin
  .from('project_members').upsert(members, { onConflict: 'project_id,user_id' })
if (mErr) { console.error(mErr); process.exit(1) }

// 5. Créer 1 tâche assignée à alice, 1 à bob (si pas déjà présentes)
const { data: existingTasks } = await supabaseAdmin
  .from('tasks').select('title').eq('project_id', project.id)
const titles = new Set((existingTasks ?? []).map((t) => t.title))

const newTasks = []
if (!titles.has('Review RLS (Alice)')) {
  newTasks.push({
    project_id: project.id,
    title: 'Review RLS (Alice)',
    status: 'in_progress',
    priority: 'high',
    assigned_to: alice.id,
    created_by: alice.id,
  })
}
if (!titles.has('Déployer Azure (Bob)')) {
  newTasks.push({
    project_id: project.id,
    title: 'Déployer Azure (Bob)',
    status: 'todo',
    priority: 'medium',
    assigned_to: bob.id,
    created_by: alice.id,
  })
}
if (newTasks.length > 0) {
  const { error: tErr } = await supabaseAdmin.from('tasks').insert(newTasks)
  if (tErr) { console.error(tErr); process.exit(1) }
}

// 6. Rapport
const { data: finalMembers } = await supabaseAdmin
  .from('project_members').select('user_id, role').eq('project_id', project.id)
const { data: finalTasks } = await supabaseAdmin
  .from('tasks').select('title, status, assigned_to').eq('project_id', project.id)

console.log(`\nPROJECT_ID = ${project.id}`)
console.log(`\nMembres du projet (${finalMembers.length}) :`)
for (const m of finalMembers) console.log(`  ${m.role.padEnd(8)} ${m.user_id}`)
console.log(`\nTâches (${finalTasks.length}) :`)
for (const t of finalTasks) console.log(`  [${t.status.padEnd(12)}] ${t.title}  → ${t.assigned_to}`)
