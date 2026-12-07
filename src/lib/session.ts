import type { User } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'

export interface Session {
  uid: string
  email: string
  role: 'runner' | 'admin'
  name: string
  age: number
  phone: string
}

interface State {
  ready: boolean // false until Supabase has told us whether someone is signed in
  session: Session | null
}

let state: State = { ready: false, session: null }
const listeners = new Set<() => void>()

function set(next: Partial<State>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

export async function loadProfile(user: User): Promise<Session> {
  const { data } = await supabase.from('profiles').select('full_name, age, phone, role').eq('id', user.id).maybeSingle()
  return {
    uid: user.id,
    email: user.email ?? '',
    role: data?.role === 'admin' ? 'admin' : 'runner',
    name: data?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? (user.email ?? '').split('@')[0],
    age: data?.age ?? 0,
    phone: data?.phone ?? '',
  }
}

/** The Google account photo, when the runner signed in with Google. */
export const googlePhotoOf = (user: User) => {
  const url = (user.user_metadata?.avatar_url ?? user.user_metadata?.picture) as string | undefined
  if (!url?.startsWith('https://')) return null
  // Google hands out a 96px version ("=s96-c"); ask for one sharp enough for retina avatars.
  return url.replace(/=s\d+-c$/, '=s256-c')
}

// Once per page load: copy the Google photo onto the profile so admins see it too.
// Fails quietly before the google_photo migration has been run.
const photoSynced = new Set<string>()
function syncGooglePhoto(user: User) {
  const url = googlePhotoOf(user)
  if (!url || photoSynced.has(user.id)) return
  photoSynced.add(user.id)
  supabase.from('profiles').update({ google_photo_url: url }).eq('id', user.id).then(() => {})
}

// Each applyUser waits on the network; only the latest one may write, so a slow profile load
// that finishes after a sign-out can't put the signed-out user back.
let applySeq = 0

async function applyUser(user: User | null) {
  const mine = ++applySeq
  if (user) syncGooglePhoto(user)
  const session = user ? await loadProfile(user) : null
  if (mine !== applySeq) return
  set({ ready: true, session })
}

supabase.auth.getSession().then(({ data }) => {
  applyUser(data.session?.user ?? null)
  if (data.session) void signOutIfDeleted()
})

/**
 * An admin can delete a runner (Admin → Runners). Their open tab still holds a sign-in that's
 * valid for up to an hour, so ask the server whether the account still exists and, if it's gone,
 * sign this tab out (the session store then goes to null and signed-in pages send them to Login).
 * Only a definite "no such user / not allowed" answer signs out; being offline never does.
 */
async function signOutIfDeleted() {
  const { data: local } = await supabase.auth.getSession()
  if (!local.session) return
  const { data, error } = await supabase.auth.getUser()
  if (data.user || !error) return
  const gone = error.status === 401 || error.status === 403 || error.status === 404 || /not exist|not found/i.test(error.message)
  if (gone) await supabase.auth.signOut({ scope: 'local' })
}

// Check again whenever they come back to the tab, and every 2 minutes while it's open.
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void signOutIfDeleted())
window.setInterval(() => document.visibilityState === 'visible' && void signOutIfDeleted(), 2 * 60_000)

supabase.auth.onAuthStateChange((_event, s) => {
  // Defer so the Supabase client isn't called from inside its own callback.
  window.setTimeout(() => applyUser(s?.user ?? null), 0)
})

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useSession() {
  return useSyncExternalStore(subscribe, () => state.session, () => null)
}

export function useAuthReady() {
  return useSyncExternalStore(subscribe, () => state.ready, () => false)
}


/** Accounts made through Google start without age/phone (the sign-up trigger stores placeholders). */
export const needsDetails = (s: Session | null) => !!s && (s.phone === '' || s.phone === '0000000000')

export async function reloadSession() {
  const { data } = await supabase.auth.getUser()
  await applyUser(data.user ?? null)
}
