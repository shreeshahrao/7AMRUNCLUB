import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  AVATAR_MAX_BYTES,
  AVATAR_PICK_MAX_BYTES,
  AVATAR_TYPES,
  GENDERS,
  MAX_AGE,
  MIN_AGE,
  saveProfile,
  type Gender,
  type ProfileExtras,
} from '../lib/profile'
import { CROPS, CropDialog } from './CropDialog'
import type { Session } from '../lib/session'
import { FormBanner, PhoneField, SelectField, TextField } from './forms'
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
 * Every profile detail except email, which never changes. Age is always worked out
 * from the date of birth.
 * - "edit": from the Profile page; the photo can be changed here (it starts as the
 *   Google photo), and location and emergency contact are optional.
 * - "complete": the one-time step after a first Google sign-in. No photo step (the
 *   Google one is used), everything is required, it can't be dismissed, and the page behind
 *   it is locked until it is saved.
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
  const [gender, setGender] = useState<Gender | ''>(extras.gender ?? '')
  const [location, setLocation] = useState(extras.location ?? '')
  const [emergency, setEmergency] = useState(extras.emergencyContact ?? '')
  const fileInput = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState('')

  useEffect(() => {
    if (!photo) return setPreview(null)
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  // Picked and checked, waiting in the crop dialog. The cropped photo (512px) is what's
  // uploaded, so it always fits the 1 MB limit even when the original is a large phone photo.
  const [cropping, setCropping] = useState<File | null>(null)
  function pick(f?: File) {
    if (!f) return
    if (!AVATAR_TYPES.includes(f.type)) return setPhotoError('Choose a JPG, PNG or WebP photo.')
    if (f.size > AVATAR_PICK_MAX_BYTES) return setPhotoError('That photo is over 10 MB. Choose a smaller one.')
    setPhotoError('')
    setCropping(f)
  }
  function cropped(f: File | null) {
    setCropping(null)
    if (!f) return
    if (f.size > AVATAR_MAX_BYTES) return setPhotoError('That photo is over 1 MB. Choose a smaller one.')
    setPhoto(f)
  }

  useEffect(() => {
    if (!onClose) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  // The mandatory step locks the page behind it: no scrolling, and no clicking or tabbing to its
  // links (the dialog itself is rendered outside #root, so it stays usable).
  useEffect(() => {
    if (!completing) return
    const root = document.getElementById('root')
    const overflow = document.body.style.overflow
    root?.setAttribute('inert', '')
    document.body.style.overflow = 'hidden'
    return () => {
      root?.removeAttribute('inert')
      document.body.style.overflow = overflow
    }
  }, [completing])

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
    gender: completing && !gender ? 'Choose your gender' : '',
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
      gender: gender || null,
      location: location.trim() || null,
      emergencyContact: emergency || null,
      photo: completing ? null : photo,
    })
    setBusy(false)
    if (!res.ok) {
      if (res.error === 'not-migrated') onSaved(true) // name, phone, age and photo did save; keep the note visible
      return setBanner(
        res.error === 'not-migrated'
          ? "Name, phone, age and photo are saved. The other details can't be saved until the latest database update is run."
          : res.error === 'upload'
            ? "Couldn't upload your photo. Check your internet and try again."
            : "Couldn't save your profile. Check your internet and try again.",
      )
    }
    onSaved()
  }
  const dialog = (
    <div role="dialog" aria-modal="true" aria-labelledby="profile-dialog-title" className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-night/70 p-3 md:p-6">
      <form noValidate onSubmit={save} className="my-auto w-full max-w-[600px] animate-rise rounded-2xl bg-page px-5 py-6 md:px-10 md:py-8">
        <p className="eyebrow text-faint">{completing ? 'One last step' : 'Your details'}</p>
        <h2 id="profile-dialog-title" className="mt-3 text-[32px] font-light leading-tight tracking-[-0.02em]">
          {completing ? 'Complete your profile' : 'Edit profile'}
        </h2>
        {completing && (
          <p className="mt-2 text-[15px] leading-6 text-faint">
            Hi {session.name.split(' ')[0]}! The club needs these details for runs.
          </p>
        )}

        {/* Only in Edit profile: first-time sign-up just uses the Google photo. */}
        {!completing && (
          <>
            <div className="mt-6 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-line">
                {preview || extras.avatarUrl ? (
                  <img
                    src={preview ?? extras.avatarUrl ?? ''}
                    alt="Your profile photo"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-display text-[20px] font-semibold text-muted">{initialsOf(session.name)}</span>
                )}
              </div>
              <div>
                <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
                  Change photo
                </Button>
                <p className="mt-2 text-xs text-faint">
                  {photo ? 'Cropped · saves with your changes' : 'JPG, PNG or WebP · you can crop it'}
                </p>
              </div>
              <input
                ref={fileInput}
                type="file"
                accept={AVATAR_TYPES.join(',')}
                className="sr-only"
                onChange={(e) => {
                  pick(e.target.files?.[0] ?? undefined)
                  e.target.value = '' // so picking the same photo again still opens the cropper
                }}
              />
              {cropping && (
                <CropDialog
                  file={cropping}
                  spec={CROPS.avatar}
                  title="Profile photo"
                  onDone={cropped}
                  onUnreadable={() => {
                    setCropping(null)
                    setPhotoError("Couldn't read that photo. Choose a JPG, PNG or WebP.")
                  }}
                />
              )}
            </div>
            {photoError && (
              <p role="alert" className="mt-2 text-[13px] font-medium text-[#dc2626]">! {photoError}</p>
            )}
          </>
        )}

        {/* Name, email, phone, date of birth, gender, location, emergency contact. Age isn't a field: it's worked out from the date of birth. */}
        <div className="mt-6 grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
          <TextField
            className="sm:col-span-2"
            label="Full name"
            autoComplete="name"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={show('name')}
          />
          {/* Full width so long addresses aren't cut off. */}
          <TextField
            className="sm:col-span-2"
            label="Email"
            type="email"
            value={session.email}
            readOnly
            disabled
            title="Email can't be changed"
          />
          <PhoneField label="Phone number" value={phone} onChange={setPhone} error={show('phone')} />
          <TextField
            label="Date of birth"
            type="date"
            min={earliest}
            max={latest}
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            error={show('dob')}
          />
          <SelectField
            label="Gender"
            placeholder="Select"
            options={GENDERS}
            value={gender}
            onChange={(e) => setGender(e.target.value as Gender)}
            error={show('gender')}
          />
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
            className="sm:col-span-2"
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
  // Outside #root while mandatory, so marking the page inert doesn't also lock the dialog.
  return completing ? createPortal(dialog, document.body) : dialog
}
