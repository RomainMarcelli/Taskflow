// Terminal 1 — Alice observe les changements temps réel.
// Lancer :  node alice-watch.js <PROJECT_ID>
// (ou fournir PROJECT_ID via .env)
import 'dotenv/config'
import { signIn } from './auth.js'
import { subscribeToProject } from './realtime.js'

const {
  ALICE_EMAIL = 'alice@example.com',
  ALICE_PASSWORD = 'Password123!',
} = process.env

const PROJECT_ID = process.argv[2] ?? process.env.PROJECT_ID
if (!PROJECT_ID) {
  console.error('Usage : node alice-watch.js <PROJECT_ID>')
  process.exit(1)
}

await signIn(ALICE_EMAIL, ALICE_PASSWORD)
console.log(`Alice connectée — écoute du projet ${PROJECT_ID}...\n`)

const unsub = subscribeToProject(PROJECT_ID, {
  onTaskCreated:     (t)    => console.log('[NEW]     Nouvelle tâche :', t.title),
  onTaskUpdated:     (n, o) => console.log(`[UPDATE]  ${o.status} → ${n.status}  (${n.title})`),
  onTaskDeleted:     (t)    => console.log('[DELETE]  Tâche supprimée :', t.id),
  onCommentAdded:    (c)    => console.log('[COMMENT] ', c.content),
  onPresenceChange:  (u)    => console.log(`[PRESENCE] En ligne : ${u.length}`),
})

process.on('SIGINT', () => {
  unsub()
  console.log('\nDéconnexion.')
  process.exit(0)
})
