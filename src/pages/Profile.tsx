import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Footer, Nav } from '../components/SiteChrome'
import { FormBanner, PhoneField, TextField } from '../components/forms'
import { Button, ButtonLink, Reveal, cx } from '../components/ui'
import { batchLabel, formatLongDate, formatPhone, type Status } from '../data/site'
import { signOut } from '../lib/auth'
import { useMyRegistrations } from '../lib/events'
import { useCountUp, useInView } from '../lib/hooks'
import { AVATAR_MAX_BYTES, AVATAR_TYPES, ageFrom, saveProfile, useProfileExtras, type ProfileExtras } from '../lib/profile'
import { reloadSession, useSession, type Session } from '../lib/session'

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function EditProfileDialog({
  session,
  initials,
  extras,
  onClose,
  onSaved,
}: {
  session: Session
  initials: string
  extras: ProfileExtras
  onClose: () => void
  onSaved: (keepOpen?: boolean) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [name, setName] = useState(session.name)
  // Google sign-ups start with a placeholder phone; don't prefill it.
  const [phone, setPhone] = useState(session.phone === '0000000000' ? '' : session.phone)
  const [age, setAge] = useState(String(session.age || ''))
  const [dob, setDob] = useState(extras.dob ?? '')
  const [location, setLocation] = useState(extras.location ?? '')
  const [emergency, setEmergency] = useState(extras.emergencyContact ?? '')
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const now = new Date()
  const latest = isoDay(new Date(now.getFullYear() - 10, now.getMonth(), now.getDate())) // runners are 10–90
  const earliest = isoDay(new Date(now.getFullYear() - 90, now.getMonth(), now.getDate()))
  const errors = {
    name: name.trim().length < 2 ? 'Enter your full name' : '',
    phone: phone.length !== 10 ? 'Enter a 10-digit phone number' : '',
    // With a date of birth the age is worked out from it, so only check it without one.
    age: !dob && (!/^\d{1,2}$/.test(age) || +age < 10 || +age > 90) ? 'Enter your age (10–90)' : '',
    dob: dob && (dob > latest || dob < earliest) ? 'Runners must be between 10 and 90 years old' : '',
    emergency:
      emergency && emergency.length !== 10
        ? 'Enter a 10-digit emergency contact'
        : emergency && emergency === phone
          ? "Emergency contact can't be your own number"
          : '',
  }
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : '')

  function pick(f?: File) {
    if (!f) return
    if (!AVATAR_TYPES.includes(f.type)) return setPhotoError('Choose a JPG, PNG or WebP photo.')
    if (f.size > AVATAR_MAX_BYTES) return setPhotoError('That photo is over 1 MB. Choose a smaller one.')
    setPhotoError('')
    setPhoto(f)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setBanner('')
    const res = await saveProfile(session.uid, {
      fullName: name,
      phone,
      age: +age,
      dob: dob || null,
      location: location.trim() || null,
      emergencyContact: emergency || null,
      photo,
    })
    setBusy(false)
    if (!res.ok) {
      if (res.error === 'not-migrated') onSaved(true) // name, phone, age and photo did save; keep the note visible
      return setBanner(
        res.error === 'not-migrated'
          ? "Name, phone, age and photo are saved. Date of birth, location and emergency contact can't be saved until the latest database update is run."
          : res.error === 'upload'
            ? "Couldn't upload your photo. Check your internet and try again."
            : "Couldn't save your profile. Check your internet and try again.",
      )
    }
    onSaved()
  }

  const shown = preview ?? extras.avatarUrl
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="edit-profile-title" className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-ink/70 p-6">
      <form noValidate onSubmit={save} className="my-auto w-full max-w-[600px] animate-rise rounded-2xl bg-page px-10 py-8">
        <p className="eyebrow text-faint">Your details</p>
        <h2 id="edit-profile-title" className="mt-3 text-[32px] font-light leading-tight tracking-[-0.02em]">
          Edit profile
        </h2>

        <div className="mt-6 flex items-center gap-5">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-line">
            {shown ? (
              <img src={shown} alt="Your profile photo" className="h-full w-full object-cover" />
            ) : (
              <span className="font-display text-[24px] font-semibold text-muted">{initials}</span>
            )}
          </div>
          <div>
            <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
              {shown ? 'Change photo' : 'Upload photo'}
            </Button>
            <p className="mt-2 text-xs text-faint">JPG, PNG or WebP · under 1 MB</p>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept={AVATAR_TYPES.join(',')}
            className="sr-only"
            onChange={(e) => pick(e.target.files?.[0] ?? undefined)}
          />
        </div>
        {photoError && (
          <p role="alert" className="mt-2 text-[13px] font-normal">! {photoError}</p>
        )}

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
          <TextField
            label="Email"
            type="email"
            value={session.email}
            readOnly
            disabled
            title="Email can't be changed"
          />
          <TextField
            label="Date of birth"
            type="date"
            min={earliest}
            max={latest}
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            error={show('dob')}
          />
          <TextField
            label={dob ? 'Age (from date of birth)' : 'Age'}
            inputMode="numeric"
            maxLength={2}
            value={dob && !errors.dob ? String(ageFrom(dob)) : age}
            disabled={!!dob}
            onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))}
            error={show('age')}
          />
          <TextField
            label="Location"
            placeholder="e.g. Mangaluru"
            autoComplete="address-level2"
            maxLength={60}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
          <PhoneField label="Emergency contact" value={emergency} onChange={setEmergency} error={show('emergency')} />
        </div>

        <div className="mt-6">
          {banner && <FormBanner>{banner}</FormBanner>}
          <div className="flex gap-3">
            <Button type="submit" arrow={!busy} disabled={busy} className="flex-1">
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}

export function StatusChip({ status }: { status: Status }) {
  return (
    <span
      className={cx(
        'inline-flex rounded-full border px-3 py-1 text-xs font-normal capitalize',
        status === 'verified' && 'border-ink bg-ink text-page',
        status === 'pending' && 'border-ink text-ink',
        status === 'rejected' && 'border-band bg-band text-muted',
      )}
    >
      {status}
    </span>
  )
}

function StatTile({ label, value, decimals = 0, suffix = '', start, action }: { label: string; value: number | null; decimals?: number; suffix?: string; start: boolean; action?: React.ReactNode }) {
  const n = useCountUp(Math.round((value ?? 0) * 10 ** decimals), start)
  return (
    <div className="rounded-xl border border-line bg-page p-6">
      <p className="font-display text-[40px] font-semibold leading-none">
        {value === null ? '—' : `${(n / 10 ** decimals).toFixed(decimals)}${suffix}`}
      </p>
      <p className="mt-3 text-xs uppercase tracking-[0.15em] text-faint">{label}</p>
      {action}
    </div>
  )
}

export default function Profile() {
  const session = useSession()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const { ref: statsRef, inView } = useInView<HTMLDivElement>()
  const registrations = useMyRegistrations(session?.uid) // undefined while loading
  const { extras, reload } = useProfileExtras(session?.uid)

  if (!session) return null
  const initials = session.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const age = extras?.dob ? ageFrom(extras.dob) : session.age
  const mine = registrations ?? []
  const live = mine.filter((r) => r.status !== 'rejected')
  const today = new Date()
  const completed = mine.filter((r) => r.status === 'verified' && new Date(`${r.date}T00:00:00`) < today)
  const eventKm = completed.reduce((sum, r) => sum + r.km, 0)
  const runsDone = completed.length
  // The one saved on the profile, else from the latest registration; a new runner may have neither.
  const lastEmergency = extras?.emergencyContact ?? mine[0]?.emergencyContact

  return (
    <>
      <Nav />
      <main>
        {/* Approved-design header: dossier eyebrow, km stat, giant ghost "KM". */}
        <section className="relative overflow-hidden bg-band pb-16 pt-[152px]">
          <p aria-hidden="true" className="pointer-events-none absolute -bottom-10 right-[4%] font-display text-[256px] font-semibold leading-none text-[#707070]/[0.14]">
            KM
          </p>
          <div className="container-site relative flex items-end justify-between">
            <div className="animate-rise">
              <p className="eyebrow">01 · Runner Dossier</p>
              <h1 className="mt-4 text-[60px] font-light leading-none tracking-[-0.025em]">User Profile</h1>
            </div>
            <div className="mr-[18%] animate-rise rounded-xl bg-page px-8 py-5 [animation-delay:100ms]">
              <p className="font-display text-[60px] font-semibold leading-none">{eventKm}</p>
              <p className="mt-2 text-xs uppercase tracking-[0.15em] text-faint">km · club runs</p>
            </div>
          </div>
        </section>

        {/* 02 · Details */}
        <section className="bg-page py-16">
          <div className="container-site flex items-center gap-8">
            <button
              type="button"
              onClick={() => extras && setEditing(true)}
              className="group relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-line"
              aria-label={extras?.avatarUrl ? 'Change photo' : 'Add photo'}
            >
              {extras?.avatarUrl ? (
                <img src={extras.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="font-display text-[28px] font-semibold text-muted">{initials}</span>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-ink/60 text-xs text-page opacity-0 transition-opacity group-hover:opacity-100">
                {extras?.avatarUrl ? 'Change photo' : 'Add photo'}
              </span>
            </button>
            <div className="flex-1">
              <p className="eyebrow">02 · Details</p>
              <h2 className="mt-2 text-[30px] font-light">{session.name}</h2>
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-[15px] text-muted">
                <div><dt className="inline text-faint">Age </dt><dd className="inline">{age}</dd></div>
                {extras?.dob && (
                  <div><dt className="inline text-faint">Born </dt><dd className="inline">{formatLongDate(extras.dob)}</dd></div>
                )}
                {extras?.location && (
                  <div><dt className="inline text-faint">Location </dt><dd className="inline">{extras.location}</dd></div>
                )}
                <div><dt className="inline text-faint">Phone </dt><dd className="inline">+91 {formatPhone(session.phone)}</dd></div>
                <div><dt className="inline text-faint">Email </dt><dd className="inline">{session.email}</dd></div>
                {lastEmergency && (
                  <div><dt className="inline text-faint">Emergency </dt><dd className="inline">+91 {formatPhone(lastEmergency)}</dd></div>
                )}
              </dl>
            </div>
            <Button variant="outline" disabled={!extras} onClick={() => setEditing(true)}>
              Edit profile
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                signOut()
                navigate('/')
              }}
            >
              Log out
            </Button>
          </div>

          <div ref={statsRef} className="container-site mt-12 grid grid-cols-3 gap-6">
            <StatTile label="Events registered" value={live.length} start={inView} />
            <StatTile label="Runs completed" value={runsDone} start={inView} />
            <StatTile label="Total km · verified runs" value={eventKm} suffix=" km" start={inView} />
          </div>
        </section>

        {/* 03 · My registrations */}
        <section className="bg-band py-24">
          <div className="container-site grid grid-cols-12 gap-6">
            <Reveal className="col-span-12 rounded-2xl bg-page p-8">
              <p className="eyebrow">03 · My registrations</p>
              {registrations === undefined ? (
                <p className="mt-6 text-[15px] text-faint">Loading your registrations…</p>
              ) : live.length === 0 ? (
                <div className="mt-6">
                  <p className="text-[15px] text-muted">You haven't registered for a run yet.</p>
                  <ButtonLink to="/register" arrow className="mt-5">
                    Register for the next run
                  </ButtonLink>
                </div>
              ) : (
                <table className="mt-5 w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-ink text-xs uppercase tracking-[0.12em] text-faint">
                      <th className="py-3 font-normal">Event</th>
                      <th className="py-3 font-normal">Date</th>
                      <th className="py-3 font-normal">Distance</th>
                      <th className="py-3 text-right font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {mine.map((r) => (
                      <tr key={r.id}>
                        <td className="py-4">
                          {r.event} <span className="text-faint">· Batch {batchLabel(r.batch)}</span>
                        </td>
                        <td className="py-4 text-muted">{formatLongDate(r.date)}</td>
                        <td className="py-4 font-display font-semibold">{r.km} KM</td>
                        <td className="py-4 text-right">
                          <StatusChip status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Reveal>
          </div>
        </section>
      </main>
      <Footer />
      {editing && extras && (
        <EditProfileDialog
          session={session}
          initials={initials}
          extras={extras}
          onClose={() => setEditing(false)}
          onSaved={(keepOpen) => {
            if (!keepOpen) setEditing(false)
            reload()
            reloadSession() // name, phone and age live on the session
          }}
        />
      )}
    </>
  )
}
