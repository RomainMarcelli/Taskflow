import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_ANON_KEY, ALICE_EMAIL = 'alice@example.com', ALICE_PASSWORD = 'Password123!' } = process.env

const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { 
  auth: { persistSession: false } 
})

async function debug() {
  console.log('=== DEBUG AUTH ===\n')
  
  const { data: signInData, error: signInErr } = await client.auth.signInWithPassword({ 
    email: ALICE_EMAIL, 
    password: ALICE_PASSWORD 
  })
  if (signInErr) {
    console.error('Erreur signIn:', signInErr)
    return
  }
  console.log('1. Login OK')
  console.log('   User ID:', signInData.user.id)
  console.log('   Token length:', signInData.session.access_token.length)
  
  const { data: userData, error: userErr } = await client.auth.getUser()
  console.log('\n2. getUser():')
  console.log('   User ID:', userData.user?.id)
  console.log('   Email:', userData.user?.email)
  
  const { data: profiles, error: profilesErr } = await client
    .from('profiles')
    .select('id, username')
    .limit(3)
  console.log('\n3. SELECT profiles:')
  console.log('   Rows:', profiles?.length, 'Error:', profilesErr?.message)
  
  console.log('\n4. INSERT project:')
  const { data: proj, error: projErr } = await client
    .from('projects')
    .insert({ name: 'Debug Test', owner_id: signInData.user.id })
    .select()
    .single()
  if (projErr) {
    console.error('   Erreur:', projErr)
  } else {
    console.log('   OK, project ID:', proj.id)
    await client.from('projects').delete().eq('id', proj.id)
    console.log('   (cleaned up)')
  }
}

debug().catch(console.error)