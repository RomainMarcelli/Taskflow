import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY } = process.env

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error('SUPABASE_URL et SUPABASE_ANON_KEY doivent être définis dans .env')
}

// Client public — utilisable côté front (respecte RLS via le JWT de l'utilisateur)
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// Client admin — à n'utiliser QUE côté serveur (Azure Functions, scripts d'admin)
// Bypasse RLS : ne jamais exposer dans le navigateur.
export const supabaseAdmin = SUPABASE_SERVICE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null

// Helper : crée un client fraîchement authentifié pour un utilisateur donné.
// Utile pour les tests multi-comptes (alice, bob) en parallèle dans le même process.
export function createUserClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  })
}
