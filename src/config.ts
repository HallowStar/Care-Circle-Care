export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
export const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY
export const authConfigured = Boolean(supabaseUrl && supabaseKey)
