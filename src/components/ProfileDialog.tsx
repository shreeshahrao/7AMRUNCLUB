import { useEffect, useState, type FormEvent } from 'react'
import { MAX_AGE, MIN_AGE, ageFrom, saveProfile, type ProfileExtras } from '../lib/profile'
import type { Session } from '../lib/session'
import { FormBanner, PhoneField, TextField } from './forms'
import { Button } from './ui'

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

/**
 * Every profile detail except email, which never changes, and the photo, which is the
 * runner's Google photo. Age is always worked out from the date of birth.
 * - "edit": from the Profile page; location and emergency contact are optional.
 * - "complete": the one-time step after a first Google sign-in. Everything is required
 *   and it can't be dismissed.
 */
export function ProfileDialog({
  mode,
  session,
  extras,
  onClose,
  onSaved,
}: {
  mode: 'edit' | 'complete'
  session: Session
  extras: ProfileExtras
  onClose?: () => void
  /** keepOpen: some details saved but not all, so the dialog stays to show why. */
  onSaved: (keepOpen?: boolean) => void
}) {
  const completing = mode === 'complete'
  const [name, setName] = useState(session.name)
  // Google sign-ups start with a placeholder phone; don't prefill it.
  const [phone, setPhone] = useState(session.phone === '0000000000' ? '' : session.phone)
  const [dob, setDob] = useState(extras.dob ?? '')
  const [location, setLocation] = useState(extras.location ?? '')
  const [emergency, setEmergency] = useState(extras.emergencyContact ?? '')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState('')

  useEffect(() => {
    if (!onClose) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const now = new Date()
  const latest = isoDay(new Date(now.getFullYear() - MIN_AGE, now.getMonth(), now.getDate()))
  const earliest = isoDay(new Date(now.getFullYear() - MAX_AGE, now.getMonth(), now.getDate()))
  const errors = {
    name: name.trim().length < 2 ? 'Enter your full name' : '',
    phone: phone.length !== 10 ? 'Enter a 10-digit phone number' : '',
    dob: !dob
      ? 'Enter your date of birth'
      : dob > latest
        ? `Runners must be ${MIN_AGE} or older`
        : dob < earliest
          ? `Runners must be ${MAX_AGE} or younger`
          : '',
    location: completing && !location.trim() ? 'Enter where you live' : '',
    emergency:
      completing && !emergency
        ? 'Enter an emergency contact'
        : emergency && emergency.length !== 10
          ? 'Enter a 10-digit emergency contact'
          : emergency && emergency === phone
            ? "Emergency contact can't be your own number"
            : '',
  }
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : '')

  async function save(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setBanner('')
    const res = await saveProfile(session.uid, {
      fullName: name,
      phone,
      dob,
      location: location.trim() || null,
      emergencyContact: emergency || null,
    })
    setBusy(false)
    if (!res.ok) {
      if (res.error === 'not-migrated') onSaved(true) // name, phone and age did save; keep the note visible
      return setBanner(
        res.error === 'not-migrated'
          ? "Name, phone and age are saved. Date of birth, location and emergency contact can't be saved until the latest database update is run."
          : "Couldn't save your profile. Check your internet and try again.",
      )
    }
    onSaved()
  }
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="profile-dialog-title" className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-ink/70 p-6">
      <form noValidate onSubmit={save} className="my-auto w-full max-w-[600px] animate-rise rounded-2xl bg-page px-10 py-8">
        <p className="eyebrow text-faint">{completing ? 'One last step' : 'Your details'}</p>
        <h2 id="profile-dialog-title" className="mt-3 text-[32px] font-light leading-tight tracking-[-0.02em]">
          {completing ? 'Complete your profile' : 'Edit profile'}
        </h2>
        {completing && (
          <p className="mt-2 text-[15px] leading-6 text-faint">
            Hi {session.name.split(' ')[0]}! The club needs these details for runs.
          </p>
        )}

        {!completing && (
          <div className="mt-6 flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-line">
              {extras.avatarUrl ? (
                <img src={extras.avatarUrl} alt="Your profile photo" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              ) : (
                <span className="font-display text-[20px] font-semibold text-muted">{initialsOf(session.name)}</span>
              )}
            </div>
            <p className="text-xs text-faint">{extras.avatarUrl ? 'Your photo comes from your Google account.' : 'Your Google account has no photo.'}</p>
          </div>
        )}

        {/* Completing: exactly name, phone, email, date of birth, location, emergency contact. */}
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4">
          <TextField
            className="col-span-2"
            label="Full name"
            autoComplete="name"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={show('name')}
          />
          <PhoneField label="Phone number" value={phone} onChange={setPhone} error={show('phone')} />
          <TextField label="Email" type="email" value={session.email} readOnly disabled title="Email can't be changed" />
          <TextField
            label="Date of birth"
            type="date"
            min={earliest}
            max={latest}
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            error={show('dob')}
          />
          {!completing && (
            <TextField
              label="Age"
              placeholder="From date of birth"
              value={dob && !errors.dob ? String(ageFrom(dob)) : ''}
              readOnly
              disabled
              title="Worked out from your date of birth"
            />
          )}
          <TextField
            label="Location"
            placeholder="e.g. Mangaluru"
            autoComplete="address-level2"
            maxLength={60}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            error={show('location')}
          />
          <PhoneField
            className={completing ? 'col-span-2' : undefined}
            label="Emergency contact"
            value={emergency}
            onChange={setEmergency}
            error={show('emergency')}
          />
        </div>

        <div className="mt-6">
          {banner && <FormBanner>{banner}</FormBanner>}
          <div className="flex gap-3">
            <Button type="submit" arrow={!busy} disabled={busy} className="flex-1">
              {busy ? 'Saving…' : completing ? 'Save and continue' : 'Save changes'}
            </Button>
            {onClose && (
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}
