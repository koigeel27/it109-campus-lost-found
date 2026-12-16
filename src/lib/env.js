// The only settings the browser gets. Both values are public by design:
// the project URL and the publishable (anon) key. Secrets never go here.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
export const functionUrl = (name) => `${SUPABASE_URL}/functions/v1/${name}`
