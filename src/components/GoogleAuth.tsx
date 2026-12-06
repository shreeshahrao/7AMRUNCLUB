import { useState } from 'react'
import { signInWithGoogle } from '../lib/auth'
import { useProfileExtras, type ProfileExtras } from '../lib/profile'
import { needsDetails, reloadSession, useSession, type Session } from '../lib/session'
import { ProfileDialog } from './ProfileDialog'

/** Google's own button style (white, grey border, coloured "G"): the one brand exception to the monochrome rule. */
export function GoogleButton({ returnTo, label = 'Continue with Google' }: { returnTo: string; label?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError('')
          const res = await signInWithGoogle(returnTo)
          // On success the browser leaves for Google, so only failures come back here.
          if (!res.ok) {
            setBusy(false)
            setError("Couldn't reach Google. Check your internet and try again.")
          }
        }}
        className="flex h-14 w-full items-center justify-center gap-3 rounded-lg border border-[#747775] bg-white text-[15px] font-medium text-[#1f1f1f] transition-colors hover:bg-[#f8f9fa] disabled:opacity-60"
      >
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {busy ? 'Opening Google…' : label}
      </button>
      {error && <p role="alert" className="mt-2 text-[13px] font-normal">! {error}</p>}
    </div>
  )
}

export function OrDivider() {
  return (
    <div className="my-6 flex items-center gap-4 text-xs uppercase tracking-[0.15em] text-faint" aria-hidden="true">
      <span className="h-px flex-1 bg-line" />
      or
      <span className="h-px flex-1 bg-line" />
    </div>
  )
}

/**
 * Runners must have every detail (phone, date of birth, gender, location, emergency contact);
 * admins only a phone, as before, since the club's own account has no birthday or gender.
 */
function profileIncomplete(session: Session, e: ProfileExtras) {
  if (needsDetails(session)) return true
  return session.role !== 'admin' && (!e.dob || !e.gender || !e.location?.trim() || !e.emergencyContact)
}

/**
 * Mandatory step after a first Google sign-in: Google gives only name, email and photo,
 * so the club asks for the rest. It can't be closed and stays on every page until saved.
 */
export function CompleteProfileGate() {
  const session = useSession()
  // Every signed-in account's details are loaded, not just ones missing a phone, so a runner with
  // a phone but no date of birth (say) is still stopped here.
  const { extras, reload } = useProfileExtras(session?.uid)
  if (!session || !extras || !profileIncomplete(session, extras)) return null
  // Closes only once the saved details read back complete; both the session and extras reload.
  return <ProfileDialog mode="complete" session={session} extras={extras} onSaved={() => (reloadSession(), reload())} />
}
