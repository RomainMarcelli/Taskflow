// Inspecte l'état actuel de la DB via l'admin client.
import 'dotenv/config'
import { supabaseAdmin } from './client.js'

const tables = ['profiles', 'projects', 'project_members', 'tasks', 'comments', 'notifications']

for (const t of tables) {
  const { data, error, count } = await supabaseAdmin
    .from(t)
    .select('*', { count: 'exact', head: true })
  if (error) console.log(`  ${t.padEnd(18)} ❌ ${error.message}`)
  else        console.log(`  ${t.padEnd(18)} ✓ ${count} ligne(s)`)
}
