import { AuthError as SupabaseAuthError } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type AuthError = 'invalid' | 'not-admin' | 'exists' | 'locked' | 'network' | 'expired' | 'unknown'
type Result = { ok: true } | { ok: false; error: AuthError }

function toError(e: unknown): AuthError {
  if (e instanceof SupabaseAuthError) {
    if (e.code === 'invalid_credentials' || e.code === 'email_address_invalid') return 'invalid'
    if (e.code === 'user_already_exists' || e.code === 'email_exists') return 'exists'
    if (e.status === 429 || e.code === 'over_request_rate_limit' || e.code === 'over_email_send_rate_limit') return 'locked'
    if (e.code === 'session_not_found' || e.code === 'otp_expired') return 'expired'
    if (e.name === 'AuthRetryableFetchError') return 'network'
  }
  if (e instanceof TypeError) return 'network' // fetch failed
  return 'unknown'
}

// Sign-in is Google only (signInWithGoogle below); there is no email/password, sign-up or reset flow.

export function signOut() {
  return supabase.auth.signOut()
}

/**
 * "Continue with Google". Leaves the site for Google, then Supabase sends the runner
 * back to `returnTo` already signed in (the session is read from the URL on arrival).
 */
export async function signInWithGoogle(returnTo: string): Promise<Result> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}${returnTo}`, queryParams: { prompt: 'select_account' } },
  })
  return error ? { ok: false, error: toError(error) } : { ok: true }
}
