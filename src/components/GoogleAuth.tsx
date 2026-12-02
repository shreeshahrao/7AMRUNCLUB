import { useState, type FormEvent } from 'react'
import { completeProfile, signInWithGoogle } from '../lib/auth'
import { needsDetails, reloadSession, useSession } from '../lib/session'
import { FormBanner, PhoneField, TextField } from './forms'
import { Button } from './ui'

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

/** One-time step for Google accounts: the club needs age and phone, which Google doesn't provide. */
export function CompleteProfileGate() {
  const session = useSession()
  const [age, setAge] = useState('')
  const [phone, setPhone] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState('')
  if (!session || !needsDetails(session)) return null

  const ageError = !/^\d{1,2}$/.test(age) || +age < 10 || +age > 90 ? 'Enter your age (10–90)' : ''
  const phoneError = !phone ? 'Enter your phone number' : phone.length !== 10 ? 'Enter a 10-digit phone number' : ''

  async function save(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (ageError || phoneError || !session) return
    setBusy(true)
    const res = await completeProfile(session.uid, +age, phone)
    if (!res.ok) {
      setBusy(false)
      return setBanner("Couldn't save your details. Check your internet and try again.")
    }
    await reloadSession()
    setBusy(false)
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="complete-title" className="fixed inset-0 z-[200] flex items-center justify-center bg-ink/70 p-6">
      <form noValidate onSubmit={save} className="w-full max-w-[440px] animate-rise rounded-2xl bg-page p-10">
        <p className="eyebrow text-faint">One last step</p>
        <h2 id="complete-title" className="mt-3 text-[32px] font-light leading-tight tracking-[-0.02em]">
          Complete your profile
        </h2>
        <p className="mt-2 text-[15px] leading-6 text-faint">Hi {session.name.split(' ')[0]}! The club needs your age and phone number for runs.</p>
        <div className="mt-8 grid grid-cols-[112px_1fr] gap-4">
          <TextField
            label="Age"
            inputMode="numeric"
            placeholder="Age"
            maxLength={2}
            autoFocus
            value={age}
            onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))}
          />
          <PhoneField label="Phone number" value={phone} onChange={setPhone} />
        </div>
        {submitted && (ageError || phoneError) && (
          <p role="alert" className="mt-2 text-[13px] font-normal">! {ageError || phoneError}</p>
        )}
        <div className="mt-8">
          {banner && <FormBanner>{banner}</FormBanner>}
          <Button type="submit" arrow={!busy} disabled={busy} className="w-full">
            {busy ? 'Saving…' : 'Save and continue'}
          </Button>
        </div>
      </form>
    </div>
  )
}
