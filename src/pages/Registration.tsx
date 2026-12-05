import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Footer, Nav } from '../components/SiteChrome'
import { FormBanner, PhoneField, TextField } from '../components/forms'
import { Button, ButtonLink, MapLink, PageHeaderBand, PhotoVeil, cx } from '../components/ui'
import {
  formatDay,
  mapLink,
  instagramUrl,
  payment,
  whatsappCommunityUrl,
  tagline,
  type Distance,
  type EventSummary,
  type Status,
} from '../data/site'
import { useStayTunedCover } from '../lib/content'
import { useUpcomingEvent } from '../lib/events'
import { useCountdown } from '../lib/hooks'
import { fetchMyEntry, fetchMyInvites, submitRegistration, watchMyEntry, type MyEntry } from '../lib/registrations'
import { useSession } from '../lib/session'

const formatTime = (hhmm: string) =>
  new Date(`2000-01-01T${hhmm}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const MAX_BYTES = 5 * 1024 * 1024
const WAIVER =
  'I voluntarily participate in this event at my own risk. I confirm that I am medically fit to participate. I understand that 7AM RUN CLUB, its organizers, volunteers, and partners are not liable for any injury, loss, or damage arising from my participation. I also understand that photographs and videos may be taken during the event and grant 7AM RUN CLUB permission to use them for promotional purposes, including on social media and other marketing materials, without compensation. I am aware that the registration fee is not refundable at any cost.'

function StepLabel({ n, children }: { n: number; children: string }) {
  return (
    <p className="eyebrow mb-4 text-faint">
      Step {n} · {children}
    </p>
  )
}

function ProofUpload({ file, onFile, error }: { file: File | null; onFile: (f: File | null) => void; error?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [tooBig, setTooBig] = useState(false)

  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const take = (f?: File) => {
    if (!f) return
    if (f.size > MAX_BYTES) {
      setTooBig(true)
      return
    }
    setTooBig(false)
    onFile(f)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    take(e.dataTransfer.files[0])
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        className="sr-only"
        onChange={(e) => take(e.target.files?.[0] ?? undefined)}
      />
      {preview ? (
        <div className="flex items-center gap-5 rounded-lg bg-band p-4">
          <img src={preview} alt="Payment screenshot preview" className="h-20 w-20 rounded-md object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-normal">{file?.name}</p>
            <p className="text-xs text-faint">{((file?.size ?? 0) / 1024).toFixed(0)} KB · private upload</p>
          </div>
          <button type="button" onClick={() => input.current?.click()} className="text-sm underline-offset-4 hover:underline">
            Replace
          </button>
          <button type="button" onClick={() => onFile(null)} className="text-sm text-muted underline-offset-4 hover:underline">
            Remove
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          data-error={error ? '' : undefined}
          className={cx(
            'flex h-28 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-sm transition-colors',
            drag ? 'border-ink bg-band' : 'border-faint hover:border-ink',
            error && 'border-2 border-solid border-[#dc2626]',
          )}
        >
          <span>↑ Drag your payment screenshot here, or browse</span>
          <span className="text-xs text-faint">JPG, PNG, WebP or HEIC · up to 5 MB</span>
        </button>
      )}
      {(error || tooBig) && (
        <p role="alert" className="mt-2 text-[13px] font-medium text-[#dc2626]">
          ! {tooBig ? 'That file is over 5 MB. Choose a smaller screenshot.' : error}
        </p>
      )}
    </div>
  )
}

/**
 * Full-width card under the event and form, buttons in one row. While the run is closed
 * the closed message already carries the community buttons, so this just says "stay tuned".
 */
function StayInTheLoop({ locked, className }: { locked: boolean; className?: string }) {
  return (
    <div className={cx('rounded-2xl bg-page p-6 md:flex md:items-center md:justify-between md:gap-6 md:px-10', className)}>
      <p className="eyebrow mb-4 text-faint md:mb-0">{locked ? 'Stay tuned' : 'Stay in the loop'}</p>
      {locked ? <p className="text-[15px] leading-6 text-muted">Please stay tuned for more updates.</p> : <CommunityLinks />}
    </div>
  )
}

/**
 * What a registered runner sees: a dark "race pass" with their status, the run's details
 * on a ticket stub, and a live countdown. Sits in the (dark) right-hand card.
 */
function RacePass({
  event,
  km,
  status,
  free,
  already,
  firstName,
  countdown,
}: {
  event: EventSummary
  km: Distance | null
  status: Status
  free: boolean
  already: boolean
  firstName: string
  countdown: string
}) {
  const badge =
    status === 'verified'
      ? { text: 'Confirmed', cls: 'bg-page text-ink', dot: 'bg-ink' }
      : status === 'rejected'
        ? { text: 'Payment not accepted', cls: 'border border-[#f87171]/60 text-[#fca5a5]', dot: 'bg-[#f87171]' }
        : free
          ? { text: 'Free entry', cls: 'border border-page/30 text-page', dot: 'bg-page' }
          : { text: 'Payment under review', cls: 'border border-page/30 text-page', dot: 'bg-page animate-pulse' }
  const note =
    status === 'rejected'
      ? "We couldn't match your payment. Contact the organiser on WhatsApp."
      : status === 'verified' || free
        ? 'See you at the start line.'
        : "Your spot is confirmed once your payment is verified."
  // "You're in" only once the spot is really theirs: a verified payment, or a free run.
  const confirmed = status === 'verified' || (free && status !== 'rejected')
  const name = firstName ? `, ${firstName}` : ''
  const heading = confirmed ? `You're in${name}.` : status === 'rejected' ? `Payment not accepted${name}.` : `Almost there${name}.`
  const lead = confirmed
    ? already
      ? "You're already registered for"
      : "You're registered for"
    : status === 'rejected'
      ? 'Your registration for'
      : already
        ? "You've already registered for"
        : "We've received your registration for"
  const leadEnd = status === 'rejected' && !confirmed ? " isn't confirmed yet." : '.'
  const details = [
    { label: 'Distance', value: km ? `${km} KM` : '—' },
    { label: 'Date', value: formatDay(event.date) },
    { label: 'Start', value: formatTime(event.startTime) },
    { label: 'Meeting point', value: event.meetingPoint },
  ]

  return (
    <div className="animate-rise">
      {/* Faint club mark behind the pass. */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-10 select-none font-script text-[160px] leading-none text-page/[0.06]">
        7AM
      </span>

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow text-page/50">Race pass</p>
        <span className={cx('inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium', badge.cls)}>
          <span aria-hidden="true" className={cx('h-1.5 w-1.5 rounded-full', badge.dot)} />
          {badge.text}
        </span>
      </div>

      <h2 className="relative mt-8 text-[40px] font-light leading-[1.05] md:text-[52px]">
        {heading}
      </h2>
      <p className="relative mt-3 text-[15px] text-page/70">
        {lead} <span className="text-page">{event.title}</span>{leadEnd} {note}
      </p>

      {/* Ticket stub: a perforated line with notches cut into the card's edges. */}
      <div className="relative my-8 border-t border-dashed border-page/25">
        <span aria-hidden="true" className="absolute -left-9 -top-3 h-6 w-6 rounded-full bg-band md:-left-[52px]" />
        <span aria-hidden="true" className="absolute -right-9 -top-3 h-6 w-6 rounded-full bg-band md:-right-[52px]" />
      </div>

      <dl className="relative grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
        {details.map((d) => (
          <div key={d.label} className="min-w-0">
            <dt className="text-[11px] uppercase tracking-[0.18em] text-page/50">{d.label}</dt>
            <dd className="mt-1.5 break-words font-display text-[17px] font-semibold leading-snug">{d.value}</dd>
          </div>
        ))}
      </dl>
      <a
        href={mapLink(event)}
        target="_blank"
        rel="noreferrer"
        className="relative mt-4 inline-flex items-center gap-1.5 text-sm text-page/80 underline-offset-4 hover:text-page hover:underline"
      >
        Directions on Google Maps <span aria-hidden="true">↗</span>
      </a>

      <div className="relative mt-8 flex flex-col gap-6 rounded-xl bg-page/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-page/50">Starts in</p>
          <p className="mt-1 font-display text-[26px] font-semibold leading-none">{countdown}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/profile"
            className="inline-flex h-12 items-center gap-2 rounded-lg bg-page px-6 text-[15px] font-medium text-ink transition-transform hover:-translate-y-0.5"
          >
            My profile <span aria-hidden="true">→</span>
          </Link>
          <Link
            to="/"
            className="inline-flex h-12 items-center rounded-lg border border-page/30 px-6 text-[15px] font-medium text-page transition-colors hover:bg-page hover:text-ink"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  )
}

/** Where runners hear about the next run first. Both open in a new tab. */
function CommunityLinks() {
  return (
    // Side by side where there's room; stacked full width on phones.
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <ButtonLink to={instagramUrl} variant="outline" className="whitespace-nowrap">
        View Instagram
      </ButtonLink>
      <ButtonLink to={whatsappCommunityUrl} arrow className="whitespace-nowrap">
        Join WhatsApp Community
      </ButtonLink>
    </div>
  )
}

/** Same card as Home's Upcoming Event while the admin hasn't published the next run. */
function StayTuned() {
  const cover = useStayTunedCover()
  return (
    <div className="grid grid-cols-12 overflow-hidden rounded-2xl border border-line bg-page shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
      <div className="relative col-span-12 bg-band md:col-span-5">
        {cover ? (
          <img src={cover} alt="The 7AM Run Club crew" className="h-full min-h-[240px] w-full object-cover md:min-h-[440px]" />
        ) : (
          <div className="h-full min-h-[240px] md:min-h-[440px]" />
        )}
        <PhotoVeil />
      </div>
      <div className="col-span-12 flex flex-col p-6 md:col-span-7 md:p-10">
        <p className="font-display text-[28px] font-semibold leading-tight">Stay Tuned for Upcoming Events</p>
        <p className="mt-2 text-[15px] text-muted">The next run will be announced here soon. Every run starts at 7.</p>
        <div className="mt-8 flex flex-col gap-1 rounded-lg bg-band px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-display text-[15px] font-semibold">Registrations open when the run is posted</p>
          <p className="text-xs uppercase tracking-[0.12em] text-faint">Coming soon</p>
        </div>
        <div className="mt-auto pt-8">
          <CommunityLinks />
        </div>
      </div>
    </div>
  )
}

/** Registers for the run the admin has published; with none published, shows Stay Tuned. */
export default function Registration() {
  const event = useUpcomingEvent() // undefined while loading, null when nothing is published
  if (event) return <RegistrationForm event={event} />
  return (
    <>
      <Nav />
      <main>
        <PageHeaderBand eyebrow="Upcoming event" title="Registration" description={tagline} />
        <section className="bg-band pb-28">
          <div className="container-site">{event === null ? <StayTuned /> : <div className="min-h-[440px]" />}</div>
        </section>
      </main>
      <Footer />
    </>
  )
}

function RegistrationForm({ event }: { event: EventSummary }) {
  const session = useSession()
  const startsAt = useMemo(() => new Date(`${event.date}T${event.startTime}:00`), [event.date, event.startTime])
  const countdown = useCountdown(startsAt)
  // The UPI ID the admin entered for this run, else the club's default.
  const upiId = event.upiId?.trim() || payment.upiId
  // A ₹0 run is free: no Pay step and no payment screenshot.
  const free = event.feeInr === 0
  const upiLink = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(payment.payee)}&am=${event.feeInr}&cu=INR`
  const when = `${formatDay(event.date)} · ${formatTime(event.startTime)} · ${event.meetingPoint}`
  // What they've typed is kept for this tab (sessionStorage), so a refresh mid-form refills it.
  // The payment screenshot can't be kept: a browser never restores a chosen file.
  const draftKey = `7am-register-draft:${event.id ?? 'run'}`
  const [draft] = useState<Partial<{ name: string; phone: string; distance: Distance; emergency: string; agreed: boolean; ranBefore: boolean }>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(draftKey) ?? '{}')
    } catch {
      return {}
    }
  })
  const [name, setName] = useState(draft.name ?? session?.name ?? '')
  const [phone, setPhone] = useState(draft.phone ?? session?.phone ?? '')
  const [distance, setDistance] = useState<Distance | null>(
    draft.distance && event.distances.includes(draft.distance) ? draft.distance : event.distances.length === 1 ? event.distances[0] : null,
  )
  const [emergency, setEmergency] = useState(draft.emergency ?? '')
  const [proof, setProof] = useState<File | null>(null)
  const [agreed, setAgreed] = useState(draft.agreed ?? false)
  const [ranBefore, setRanBefore] = useState<boolean | null>(draft.ranBefore ?? null) // "Have you run with 7 AM RUN CLUB before?"
  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ name, phone, distance, emergency, agreed, ranBefore }))
    } catch {
      // storage blocked: the form just won't survive a refresh
    }
  }, [draftKey, name, phone, distance, emergency, agreed, ranBefore])
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  // Registered (here or before): nothing left to refill.
  useEffect(() => {
    if (!done) return
    try {
      sessionStorage.removeItem(draftKey)
    } catch {
      // storage blocked
    }
  }, [done, draftKey])
  const [already, setAlready] = useState(false)
  // Their registration for this run, if any: undefined while looking it up. Coming back to
  // Register after registering shows "You're registered" and its status, not the form again.
  const [entry, setEntry] = useState<MyEntry | null | undefined>(session && event.id ? undefined : null)
  const registeredHere = useRef(false)
  useEffect(() => {
    if (!session || !event.id) return setEntry(null)
    let live = true
    const load = () =>
      fetchMyEntry(session.uid, event.id!).then((found) => {
        if (!live) return
        // A failed re-check returns null; never let that flip a registered runner back to the form.
        if (!found) return setEntry((prev) => prev ?? null)
        setEntry(found)
        if (!registeredHere.current) setAlready(true) // "You're registered", not "already", right after they register
        setDone(true)
      })
    load()
    // Live: "Payment under review" turns into "Confirmed" as soon as an admin verifies it.
    const stop = watchMyEntry(session.uid, load)
    return () => {
      live = false
      stop()
    }
  }, [session, event.id])
  const [banner, setBanner] = useState('')

  // An admin can invite this runner (Admin → Event → Invite runners): it lets them in
  // while the run is closed or full. It's applied only when they arrive from the
  // "You're invited" bar's Register now (?invite=<id>), and must still be theirs,
  // unused and for this run — the id alone grants nothing.
  const requested = useSearchParams()[0].get('invite')
  const [inviteId, setInviteId] = useState<string | null>(null)
  const [invite, setInvite] = useState<'checking' | 'valid' | 'none' | 'used'>(requested ? 'checking' : 'none')
  useEffect(() => {
    if (!requested || !session || !event.id) return setInvite('none')
    let live = true
    fetchMyInvites(session.uid).then((mine) => {
      if (!live) return
      const found = mine.find((i) => i.id === requested && i.eventId === event.id)
      setInviteId(found?.id ?? null)
      setInvite(found ? 'valid' : 'none')
    })
    return () => {
      live = false
    }
  }, [requested, session, event.id])
  // The page re-checks the run every 30s; refusedAsClosed covers an admin closing it (or it
  // filling up) in between, when Register Now comes back refused.
  const [refusedAsClosed, setRefusedAsClosed] = useState(false)
  const full = !!event.full
  const closed = event.registrationOpen === false || full || refusedAsClosed
  const locked = closed && invite !== 'valid' && !done
  const showPay = !locked && !done && entry !== undefined

  const errors = {
    name: name.trim().length < 2 ? 'Enter your full name' : '',
    phone: phone.length !== 10 ? 'Enter a 10-digit phone number' : '',
    distance: !distance ? 'Choose 5 KM or 3 KM' : '',
    emergency:
      emergency.length !== 10 ? 'Enter a 10-digit emergency contact' : emergency === phone ? "Emergency contact can't be your own number" : '',
    proof: !free && !proof ? 'Upload your payment screenshot' : '',
    ranBefore: ranBefore === null ? 'Tell us if you have run with us before' : '',
  }
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : '')
  // Named in the banner, so the runner knows exactly what's left.
  const LABELS: Record<keyof typeof errors, string> = {
    name: 'Full name',
    phone: 'Phone number',
    distance: 'Distance',
    emergency: 'Emergency contact',
    proof: 'Payment screenshot',
    ranBefore: 'Run with us before?',
  }
  const missing = submitted ? (Object.keys(errors) as (keyof typeof errors)[]).filter((k) => errors[k]).map((k) => LABELS[k]) : []

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    setBanner('')
    if (Object.values(errors).some(Boolean)) {
      // Bring the first problem into view; on a phone it's often far above the button.
      requestAnimationFrame(() =>
        document.querySelector('[aria-invalid="true"], [data-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      )
      return
    }
    if (!distance || ranBefore === null || !session || !event.id) return
    setBusy(true)
    const res = await submitRegistration({
      eventId: event.id,
      uid: session.uid,
      fullName: name,
      phone,
      emergency,
      km: distance,
      proof: free ? null : proof,
      ranBefore,
      inviteId: invite === 'valid' && inviteId ? inviteId : undefined,
    })
    setBusy(false)
    if (res.ok) {
      registeredHere.current = true
      setEntry({ km: distance, status: 'pending' })
      return setDone(true)
    }
    if (res.error === 'already') {
      setAlready(true)
      setEntry((await fetchMyEntry(session.uid, event.id)) ?? null)
      return setDone(true)
    }
    if (res.error === 'invite-used') setInvite('used')
    if (res.error === 'closed') return setRefusedAsClosed(true) // shows the "Registrations closed" screen
    setBanner(
      res.error === 'invite-used'
        ? "Your invite for this run has already been used or was removed. Ask the organiser if you think that's wrong."
        : res.error === 'upload'
          ? "Couldn't upload your payment screenshot. Check your internet and try again."
          : "Couldn't register you. Check your internet and try again.",
    )
  }

  return (
    <>
      <Nav />
      <main>
        <PageHeaderBand eyebrow={event.title} title="Registration" description={tagline} />
        <section className="bg-band pb-16 md:pb-28">
          {/* The admin's announcement, exactly as typed (line breaks and emoji kept). */}
          {event.details?.trim() && (
            <div className="container-site mb-6">
              <div className="rounded-2xl bg-page p-6 md:p-10">
                <p className="eyebrow text-faint">About this run</p>
                <p className="mt-5 max-w-[760px] whitespace-pre-line break-words text-[16px] leading-7 md:text-[17px] md:leading-8">{event.details.trim()}</p>
              </div>
            </div>
          )}
          {/* Event + payment beside the form on wide screens; stacked, event first, on phones. */}
          {/* Once registered both cards are short, so they match heights; while registering the
              event card stays its own height and sticks beside the long form. */}
          <div className={cx('container-site grid grid-cols-12 gap-6', done ? 'items-stretch' : 'items-start')}>
            <aside className={cx('col-span-12 space-y-6 md:col-span-5', !done && 'md:sticky md:top-24')}>
              {done ? (
                // Registered: the cover fills the card under a dark fade, with just the run and
                // its date, matching the race pass beside it (which has the rest).
                <div className="relative h-full min-h-[340px] overflow-hidden rounded-2xl bg-ink text-page">
                  <img src={event.cover} alt={`Cover for ${event.title}`} className="absolute inset-0 h-full w-full object-cover" />
                  <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/10" />
                  <div className="relative flex h-full min-h-[340px] flex-col justify-end p-6 md:p-8">
                    <p className="eyebrow text-page/60">You're registered for</p>
                    <h2 className="mt-3 text-[36px] font-light leading-[1.05] md:text-[44px]">{event.title}</h2>
                    <p className="mt-5 inline-flex items-center gap-2 self-start rounded-full border border-page/30 bg-ink/30 px-4 py-1.5 font-display text-sm font-semibold tracking-wide backdrop-blur-sm">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <rect x="3.5" y="5" width="17" height="15" rx="2" stroke="currentColor" strokeWidth="1.6" />
                        <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                      </svg>
                      {formatDay(event.date)}
                    </p>
                  </div>
                </div>
              ) : (
              <div className="overflow-hidden rounded-2xl bg-page">
                <img src={event.cover} alt={`Cover for ${event.title}`} className="aspect-[4/3] w-full object-cover" />
                <div className="p-6">
                  <p className="eyebrow text-faint">Register for</p>
                  <h2 className="mt-2 text-[30px] font-light leading-tight">{event.title}</h2>
                  <p className="mt-2 text-[15px] text-muted">{when}</p>
                  <MapLink href={mapLink(event)} className="mt-2" />
                  <p className="mt-3 text-sm text-muted">
                    Starts in <span className="font-display font-semibold text-ink">{countdown.label}</span>
                    {/* No spots-left count: only admins see how many have registered. */}
                    {closed ? <> · {full ? 'Full' : 'Registrations closed'}</> : <> · Limited slots</>}
                  </p>
                </div>
              </div>
              )}
              {/* How to pay: only while they still have to (not once registered, nor when nobody can register). */}
              {showPay && free && (
                <div className="rounded-2xl bg-page p-6">
                  <p className="eyebrow text-faint">Entry</p>
                  <p className="mt-3 font-display text-[28px] font-semibold leading-none">Free</p>
                  <p className="mt-2 text-sm text-faint">Free run · no payment needed</p>
                </div>
              )}
              {showPay && !free && <div className="rounded-2xl bg-page p-6">
                <StepLabel n={2}>Pay</StepLabel>
                <div className="flex flex-wrap items-center gap-6">
                  <div className="rounded-lg border border-line p-3">
                    {/* The QR the admin uploaded for this run; only generated when there isn't one. */}
                    {event.qrUrl ? (
                      <img src={event.qrUrl} alt={`Payment QR code for ${upiId}`} className="h-[152px] w-[152px] object-contain" />
                    ) : (
                      <QRCodeSVG value={upiLink} size={152} fgColor="#2b2b2b" bgColor="#ffffff" />
                    )}
                  </div>
                  <div>
                    <p className="text-[15px]">
                      Pay <span className="font-display text-[28px] font-semibold">₹{event.feeInr}</span>
                    </p>
                    <p className="mt-1 text-sm text-faint">Scan with any UPI app</p>
                    <p className="mt-1 text-sm text-faint">UPI: {upiId}</p>
                  </div>
                </div>
              </div>}
            </aside>

            {/* Right: form */}
            <div
              className={cx(
                'col-span-12 rounded-2xl p-6 md:col-span-7 md:p-10',
                done ? 'relative flex flex-col justify-center overflow-hidden bg-ink text-page' : 'bg-page',
              )}
            >
              {done ? (
                <RacePass
                  event={event}
                  km={entry?.km ?? distance}
                  status={entry?.status ?? 'pending'}
                  free={free}
                  already={already}
                  firstName={name.trim().split(/\s+/)[0] ?? ''}
                  countdown={countdown.label}
                />
              ) : entry === undefined ? (
                <p className="py-10 text-center text-sm text-muted">Checking your registration…</p>
              ) : invite === 'checking' && closed ? (
                <p className="py-10 text-center text-sm text-muted">Checking your invite…</p>
              ) : locked ? (
                <div className="animate-rise py-6">
                  <p className="eyebrow text-faint">{full ? 'Run full' : 'Registrations closed'}</p>
                  <h2 className="mt-4 text-[28px] font-light leading-tight md:text-[36px]">
                    {full ? `${event.title} is full` : `Registrations for ${event.title} are closed`}
                  </h2>
                  <p className="mt-3 max-w-[460px] text-[15px] leading-6 text-muted">
                    {invite === 'used'
                      ? "Your invite for this run has already been used or was removed. Ask the organiser if you think that's wrong."
                      : 'Join the WhatsApp community to hear first when spots open up or the next run is posted.'}
                  </p>
                  <div className="mt-10">
                    <CommunityLinks />
                  </div>
                </div>
              ) : (
                <form noValidate onSubmit={onSubmit}>
                  {closed && invite === 'valid' && (
                    <p className="mb-8 rounded-lg bg-band px-5 py-4 text-sm">
                      <span className="font-medium">You've been invited.</span> Registrations are {full ? 'full' : 'closed'}, but the
                      organiser has saved you a spot. Register below.
                    </p>
                  )}
                  <StepLabel n={1}>Your details</StepLabel>
                  <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
                    <TextField label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={show('name')} />
                    <PhoneField label="Phone number" value={phone} onChange={setPhone} error={show('phone')} />
                    <div>
                      <p className="mb-2 text-sm font-normal">Distance</p>
                      <div
                        role="radiogroup"
                        aria-label="Distance"
                        data-error={show('distance') ? '' : undefined}
                        className={cx('relative grid h-14 grid-cols-2 rounded-lg bg-band p-1', show('distance') && 'ring-2 ring-[#dc2626]')}
                      >
                        <span
                          aria-hidden="true"
                          className={cx(
                            'absolute inset-y-1 w-[calc(50%-4px)] rounded-md bg-ink transition-transform duration-200',
                            distance === null && 'opacity-0',
                            distance === 3 ? 'translate-x-full' : 'translate-x-0',
                          )}
                          style={{ left: 4 }}
                        />
                        {event.distances.map((d) => (
                          <button
                            key={d}
                            type="button"
                            role="radio"
                            aria-checked={distance === d}
                            onClick={() => setDistance(d)}
                            className={cx('relative z-10 rounded-md text-[15px] font-medium transition-colors', distance === d ? 'text-page' : 'text-ink')}
                          >
                            {d} KM
                          </button>
                        ))}
                      </div>
                      {show('distance') && <p role="alert" className="mt-2 text-[13px] font-medium text-[#dc2626]">! {show('distance')}</p>}
                    </div>
                    <PhoneField label="Emergency contact number" value={emergency} onChange={setEmergency} error={show('emergency')} />
                  </div>

                  {!free && (
                    <div className="mt-10">
                      <StepLabel n={3}>Payment proof</StepLabel>
                      <ProofUpload file={proof} onFile={setProof} error={show('proof')} />
                    </div>
                  )}

                  <div className="mt-8">
                    <p className="mb-3 text-sm font-normal">Have you run with 7 AM RUN CLUB before?</p>
                    <div
                      role="radiogroup"
                      aria-label="Have you run with 7 AM RUN CLUB before?"
                      data-error={show('ranBefore') ? '' : undefined}
                      className={cx('grid grid-cols-1 gap-3 rounded-lg sm:grid-cols-2', show('ranBefore') && 'ring-2 ring-[#dc2626] ring-offset-4')}
                    >
                      {[
                        { value: true, label: 'Yes' },
                        { value: false, label: 'No, excited to run for the first time' },
                      ].map((o) => (
                        <button
                          key={o.label}
                          type="button"
                          role="radio"
                          aria-checked={ranBefore === o.value}
                          onClick={() => setRanBefore(o.value)}
                          className={cx(
                            'min-h-14 rounded-lg px-5 py-3 text-left text-[15px] transition-colors',
                            ranBefore === o.value ? 'bg-ink text-page' : 'bg-band text-ink hover:bg-pill',
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                    {show('ranBefore') && <p role="alert" className="mt-2 text-[13px] font-medium text-[#dc2626]">! {show('ranBefore')}</p>}
                  </div>

                  <label className="mt-8 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-muted">
                    {/* The tick is drawn over the box: Tailwind couldn't build the old data-URL background, so it never showed. */}
                    <span className="relative mt-0.5 flex h-5 w-5 shrink-0">
                      <input
                        type="checkbox"
                        checked={agreed}
                        onChange={(e) => setAgreed(e.target.checked)}
                        className="peer h-5 w-5 cursor-pointer appearance-none rounded border-[1.5px] border-ink bg-page checked:bg-ink"
                      />
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="pointer-events-none absolute inset-0 m-auto h-4 w-4 opacity-0 peer-checked:opacity-100"
                      >
                        <path d="M4 8.5l2.5 2.5L12 5.5" stroke="white" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span>{WAIVER}</span>
                  </label>

                  <div className="mt-8">
                    {missing.length > 0 && <FormBanner>Fix the fields highlighted in red to finish registering: {missing.join(', ')}.</FormBanner>}
                    {banner && <FormBanner>{banner}</FormBanner>}
                    <Button type="submit" arrow={!busy} disabled={!agreed || busy} className="w-full">
                      {busy ? 'Registering…' : 'Register Now'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
          {/* Outside the grid above, so the sticky event card stops before it instead of sliding over it. */}
          <div className="container-site mt-6">
            <StayInTheLoop locked={locked} />
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
