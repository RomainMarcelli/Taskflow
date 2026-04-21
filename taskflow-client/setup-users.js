// Crée alice et bob via l'API admin Supabase (idempotent).
// Lancer :  node setup-users.js
import 'dotenv/config'
import { supabaseAdmin } from './client.js'

if (!supabaseAdmin) {
  console.error('SUPABASE_SERVICE_KEY manquant dans .env')
  process.exit(1)
}

const users = [
  { email: process.env.ALICE_EMAIL ?? 'alice@example.com',
    password: process.env.ALICE_PASSWORD ?? 'Password123!',
    metadata: { username: 'alice', full_name: 'Alice Martin' } },
  { email: process.env.BOB_EMAIL ?? 'bob@example.com',
    password: process.env.BOB_PASSWORD ?? 'Password123!',
    metadata: { username: 'bob', full_name: 'Bob Dupont' } },
]

for (const u of users) {
  // Vérifier si l'utilisateur existe déjà
  const { data: list } = await supabaseAdmin.auth.admin.listUsers()
  const existing = list.users.find((x) => x.email === u.email)

  if (existing) {
    console.log(`[skip] ${u.email} existe déjà (id=${existing.id})`)
    continue
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: u.email,
    password: u.password,
    email_confirm: true,
    user_metadata: u.metadata,
  })
  if (error) {
    console.error(`[fail] ${u.email} :`, error.message)
    process.exit(1)
  }
  console.log(`[ok]   ${u.email} créé (id=${data.user.id})`)
}

// Afficher les UUIDs pour info
const { data: list } = await supabaseAdmin.auth.admin.listUsers()
console.log('\n── UUIDs ──')
for (const u of list.users) console.log(`  ${u.email.padEnd(25)} ${u.id}`)
