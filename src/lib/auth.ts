import { AuthError as SupabaseAuthError } from '@supabase/supabase-js'
import { endRecovery, loadProfile } from './session'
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

const clean = (email: string) => email.trim().toLowerCase()

export async function signIn(email: string, password: string): Promise<Result> {
  const { error } = await supabase.auth.signInWithPassword({ email: clean(email), password })
  return error ? { ok: false, error: toError(error) } : { ok: true }
}

/** Signs in, then only keeps the session if profiles.role is "admin". */
export async function signInAdmin(email: string, password: string): Promise<Result> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: clean(email), password })
  if (error) return { ok: false, error: toError(error) }
  const profile = await loadProfile(data.user)
  if (profile.role !== 'admin') {
    await supabase.auth.signOut()
    return { ok: false, error: 'not-admin' }
  }
  return { ok: true }
}

/**
 * Creates the account. The profiles row (role "runner") is created by the
 * on_auth_user_created trigger from this metadata, so it can't be skipped or forged.
 */
export async function signUp(input: { name: string; age: number; phone: string; email: string; password: string }): Promise<Result> {
  const { data, error } = await supabase.auth.signUp({
    email: clean(input.email),
    password: input.password,
    options: { data: { full_name: input.name.trim(), age: input.age, phone: input.phone } },
  })
  if (error) return { ok: false, error: toError(error) }
  // With email confirmation off, Supabase returns a session straight away.
  // An existing email comes back as a user with no identities.
  if (data.user && data.user.identities?.length === 0) return { ok: false, error: 'exists' }
  return { ok: true }
}

/** Always reports success unless offline, so the page never reveals whether an email has an account. */
export async function sendResetLink(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(clean(email), {
    redirectTo: `${window.location.origin}/forgot-password?step=reset`,
  })
  if (error && toError(error) === 'network') return { ok: false as const, error: 'network' as const }
  return { ok: true as const }
}

/** Called on the reset link: the recovery session from the email signs the user in temporarily. */
export async function updatePassword(password: string): Promise<Result> {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { ok: false, error: toError(error) }
  endRecovery()
  return { ok: true }
}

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

/** Saves age + phone for accounts created through Google (which only gives name and email). */
export async function completeProfile(uid: string, age: number, phone: string): Promise<Result> {
  const { error } = await supabase.from('profiles').update({ age, phone }).eq('id', uid)
  if (error) return { ok: false, error: 'unknown' }
  return { ok: true }
}
