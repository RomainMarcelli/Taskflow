// Débug RLS : voit ce qu'Alice voit réellement.
import 'dotenv/config'
import { supabase } from './client.js'
import { supabaseAdmin } from './client.js'
import { signIn } from './auth.js'

await signIn(process.env.ALICE_EMAIL, process.env.ALICE_PASSWORD)
const { data: { user } } = await supabase.auth.getUser()
console.log('Connectée en tant que :', user.email, user.id)

const pm = await supabase.from('project_members').select('*')
console.log('project_members (vue par Alice) :', pm)

const prj = await supabase.from('projects').select('*')
console.log('projects (vue par Alice) :', prj)

const tasks = await supabase.from('tasks').select('*')
console.log('tasks (vue par Alice) :', tasks)

// Contrôle : ce que voit service_role
console.log('\n--- Contrôle via service_role ---')
const adminPm = await supabaseAdmin.from('project_members').select('*').eq('user_id', user.id)
console.log('project_members d\'Alice (admin) :', adminPm.data)
