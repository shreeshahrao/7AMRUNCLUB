import { createClient } from '@supabase/supabase-js'

// Project URL and PUBLISHABLE key. Both are public by design (they ship to every browser);
// every table is protected by Row Level Security in supabase/migrations. .env.local or the
// host's environment can override them; the fallbacks are for hosts that don't pass env vars
// (e.g. SketchXFlow's live site). Never put the service_role / secret key here.
const SUPABASE_URL = 'https://lpghersrafhirlwsxwof.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_MopO09fA6NAJIe2gjkhYnw_q4rHMyk5'
// Host env values are trimmed and checked by shape: a swapped pair (key in the URL slot,
// as once happened on SketchXFlow) or a stray quote would otherwise break every request.
const envValues = [import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY]
  .map((v) => (typeof v === 'string' ? v.trim().replace(/^['"]|['"]$/g, '') : ''))
const isUrl = (v: string) => /^https?:\/\/\S+$/.test(v)
const isKey = (v: string) => /^(sb_publishable_|eyJ)\S+$/.test(v)
const url = (envValues.find(isUrl) ?? SUPABASE_URL).replace(/\/+$/, '')
const anonKey = envValues.find(isKey) ?? SUPABASE_PUBLISHABLE_KEY

export const supabase = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  // Always ask the server, never the browser's HTTP cache. Some API answers (e.g. a 300 error)
  // may be cached by the browser and replayed long after the cause is fixed: an admin's
  // Registrations list kept showing a schema error that had already been fixed (9 Dec).
  global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
})
