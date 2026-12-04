import { createClient } from '@supabase/supabase-js'

// Project URL and PUBLISHABLE key. Both are public by design (they ship to every browser);
// every table is protected by Row Level Security in supabase/migrations. .env.local or the
// host's environment can override them; the fallbacks are for hosts that don't pass env vars
// (e.g. SketchXFlow's live site). Never put the service_role / secret key here.
const SUPABASE_URL = 'https://lpghersrafhirlwsxwof.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_MopO09fA6NAJIe2gjkhYnw_q4rHMyk5'
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || SUPABASE_URL
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || SUPABASE_PUBLISHABLE_KEY

export const supabase = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
