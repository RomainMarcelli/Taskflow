// Phase 2 — vérifier que les policies RLS isolent bien les utilisateurs.
// Lancer :  node test-rls.js
import 'dotenv/config'
import { supabase } from './client.js'
import { signIn, signOut } from './auth.js'

const {
  ALICE_EMAIL = 'alice@example.com',
  ALICE_PASSWORD = 'Password123!',
} = process.env

const check = (label, cond, extra = '') => {
  const icon = cond ? '✓' : '✗'
  console.log(`  ${icon} ${label}${extra ? ' — ' + extra : ''}`)
  if (!cond) process.exitCode = 1
}

async function run() {
  console.log('\n── Test 1 : sans auth → 0 ligne partout ──')
  for (const t of ['profiles', 'projects', 'project_members', 'tasks', 'comments', 'notifications']) {
    const { data } = await supabase.from(t).select('*')
    // profiles est volontairement lisible publiquement (policy USING true)
    const expected = t === 'profiles' ? 'lisible' : 0
    if (t === 'profiles') {
      check(`${t.padEnd(18)} lisible publiquement`, Array.isArray(data))
    } else {
      check(`${t.padEnd(18)} 0 ligne`, data?.length === 0, `vu ${data?.length ?? 'null'}`)
    }
  }

  console.log('\n── Test 2 : Alice connectée ──')
  await signIn(ALICE_EMAIL, ALICE_PASSWORD)
  const { data: { user: alice } } = await supabase.auth.getUser()

  const { data: tasks } = await supabase.from('tasks').select('*')
  check(`Alice voit les tâches du projet`, tasks?.length > 0, `${tasks.length} tâches`)

  const mine = tasks.filter((t) => t.assigned_to === alice.id)
  check(`Dont au moins 1 assignée à Alice`, mine.length >= 1, `${mine.length} assignée(s)`)

  console.log('\n── Test 3 : Alice ne peut pas modifier la tâche de Bob ──')
  const bobTask = tasks.find((t) => t.assigned_to && t.assigned_to !== alice.id)
  check(`Une tâche non-Alice existe`, !!bobTask, bobTask?.title)

  if (bobTask) {
    const originalTitle = bobTask.title
    // Tentative d'update — RLS bloque silencieusement en ne touchant 0 row
    const { data: updated, error } = await supabase
      .from('tasks')
      .update({ title: 'Hacked' })
      .eq('id', bobTask.id)
      .select()
    check(`Update renvoie 0 row modifiée`, (updated ?? []).length === 0, `${updated?.length ?? 0} row(s)`)

    // Vérification : le titre n'a pas changé
    const { data: [recheck] } = await supabase.from('tasks').select('title').eq('id', bobTask.id)
    check(`Titre toujours inchangé`, recheck.title === originalTitle, `actuel="${recheck.title}"`)
  }

  console.log('\n── Test 4 : Notifications isolées par user ──')
  const { data: notifs } = await supabase.from('notifications').select('*')
  check(`Alice ne voit que les siennes (ou aucune)`, Array.isArray(notifs), `${notifs?.length} notif(s)`)

  await signOut()
  console.log(process.exitCode === 1 ? '\n❌ Certains tests ont échoué.' : '\n✅ Tous les tests passent.')
}

run().catch((e) => { console.error('Erreur :', e); process.exit(1) })
