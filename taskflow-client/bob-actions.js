// Terminal 2 — Bob crée et fait progresser une tâche.
// Lancer :  node bob-actions.js <PROJECT_ID>
import 'dotenv/config'
import { signIn } from './auth.js'
import { createTask, updateTaskStatus, addComment } from './tasks.js'
import { supabase } from './client.js'

const {
  BOB_EMAIL = 'bob@example.com',
  BOB_PASSWORD = 'Password123!',
} = process.env

const PROJECT_ID = process.argv[2] ?? process.env.PROJECT_ID
if (!PROJECT_ID) {
  console.error('Usage : node bob-actions.js <PROJECT_ID>')
  process.exit(1)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

await signIn(BOB_EMAIL, BOB_PASSWORD)
const { data: { user: bob } } = await supabase.auth.getUser()
console.log(`Bob connecté — actions sur ${PROJECT_ID}...\n`)

const task = await createTask(PROJECT_ID, {
  title: 'Implémenter le Realtime',
  priority: 'high',
  assignedTo: bob.id,   // Bob s'auto-assigne → il peut mettre à jour via tasks_update RLS
  // fileUrl / fileName seraient renseignés après un upload Uploadthing :
  //   const { url, name } = await uploadFile(...)
  //   taskData.fileUrl = url; taskData.fileName = name
})
console.log('Tâche créée :', task.id)

await sleep(1000)
await updateTaskStatus(task.id, 'in_progress')
console.log('Statut → in_progress')

await sleep(1000)
await addComment(task.id, 'Je commence maintenant !')
console.log('Commentaire ajouté')

await sleep(1000)
await updateTaskStatus(task.id, 'done')
console.log('Statut → done')
