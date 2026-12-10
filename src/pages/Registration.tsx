import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EventCarousel, RacePass, RegisteredCover } from '../components/RacePass'
import { SketchXFlowBand } from '../components/SketchXFlowCredit'
import { Footer, Nav } from '../components/SiteChrome'
import { RunDateStrip, runDays } from '../components/RunDates'
import { FormBanner, PhoneField, TextField } from '../components/forms'
import { Button, ButtonLink, MapLink, PageHeaderBand, PhotoVeil, cx } from '../components/ui'
import {
  formatDay,
  mapLink,
  instagramUrl,
  payment,
  stravaUrl,
  whatsappCommunityUrl,
  taglineParts,
  kmLabel,
  inOrder,
  type Choice,
  type EventSummary,
} from '../data/site'
import { useStayTunedCover } from '../lib/content'
import { isSoldOut, useUpcomingEvents } from '../lib/events'
import { useCountdown } from '../lib/hooks'
import { fetchMyEntry, fetchMyInvites, submitRegistration, watchMyEntry, type MyEntry } from '../lib/registrations'
import { useSession } from '../lib/session'

const formatTime = (hhmm: string) =>
  new Date(`2000-01-01T${hhmm}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const MAX_BYTES = 5 * 1024 * 1024
const WAIVER =
  'I voluntarily participate in this event at my own risk. I confirm that I am medically fit to participate. I understand that 7AM RUN CLUB, its organizers, volunteers, and partners are not liable for any injury, loss, or damage arising from my participation. I also understand that photographs and videos may be taken during the event and grant 7AM RUN CLUB permission to use them for promotional purposes, including on social media and other marketing materials, without compensation. I am aware that the registration fee is not refundable at any cost.'

/** A section's small title: "Pay", "Add your details", "Payment proof" (no step numbers). */
function StepLabel({ children }: { children: string }) {
  return <p className="eyebrow mb-4 text-faint">{children}</p>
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

/** Where runners hear about the next run first. All open in a new tab. */
function CommunityLinks() {
  return (
    // Side by side where there's room; stacked full width on phones.
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <ButtonLink to={instagramUrl} variant="outline" className="whitespace-nowrap">
        View Instagram
      </ButtonLink>
      <ButtonLink to={stravaUrl} variant="outline" className="whitespace-nowrap">
        Join 7AM Strava Group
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
        <p className="mt-2 text-[15px] text-muted">The next run will be announced here soon. Keep an eye on this page.</p>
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

/**
 * Registers for one published run: the one in the link (?run=<id>, from its Register Now on Home
 * or an invite), else the soonest. With several open, a picker switches between them. With none
 * published, shows Stay Tuned.
 */
export default function Registration() {
  const runs = useUpcomingEvents() // undefined while loading, [] when nothing is published
  const wanted = useSearchParams()[0].get('run')
  const event = runs?.find((r) => r.id === wanted) ?? runs?.[0]
  // keyed by run, so switching runs starts that run's own form (and its own saved draft)
  if (event) return <RegistrationForm key={event.id} event={event} runs={runs ?? []} />
  return (
    <>
      <Nav />
      <main>
        <PageHeaderBand eyebrow="Upcoming event" title="Registration" description={taglineParts[0]} />
        <section className="bg-band pb-28">
          <div className="container-site">{runs ? <StayTuned /> : <div className="min-h-[440px]" />}</div>
        </section>
      </main>
      <Footer />
    </>
  )
}

/**
 * Several runs open at once: a date strip (one tab per day with a run) picks the day, and the
 * run being registered for is that day's first. A day with more than one run also lists them.
 */
function RunPicker({ runs, current }: { runs: EventSummary[]; current: EventSummary }) {
  const days = runDays(runs)
  const today = days.find((d) => d.date === current.date)?.runs ?? [current]
  return (
    <div className="container-site mb-6">
      <div className="rounded-2xl bg-page p-6 md:px-10 md:py-8">
        <p className="eyebrow text-faint">Choose your run</p>
        <RunDateStrip days={days} selected={current.date} hrefOf={(date) => `/register?run=${days.find((d) => d.date === date)!.runs[0].id}`} className="mt-4" />
        {today.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-3">
            {today.map((r) => {
              const shut = r.registrationOpen === false || !!r.full
              return (
                <Link
                  key={r.id}
                  to={`/register?run=${r.id}`}
                  replace
                  aria-current={r.id === current.id ? 'true' : undefined}
                  className={cx(
                    'inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors',
                    r.id === current.id ? 'bg-ink text-page' : 'border border-line text-ink hover:bg-band',
                  )}
                >
                  <span className="font-medium">{r.title}</span>
                  <span className={r.id === current.id ? 'text-page/70' : 'text-faint'}>
                    {formatTime(r.startTime)}
                    {shut && ` · ${r.full ? 'Sold out' : 'Closed'}`}
                  </span>
                </Link>
              )
            })}
          </div>
        )}
        {/* The chosen day's run, named under the strip so it's clear what's being registered for. */}
        {today.length === 1 && (
          <p className="mt-4 text-[15px]">
            <span className="font-medium">{current.title}</span>
            <span className="text-faint">
              {' '}
              · {formatTime(current.startTime)} · {current.meetingPoint}
              {(current.registrationOpen === false || current.full) && ` · ${current.full ? 'Sold out' : 'Registrations closed'}`}
            </span>
          </p>
        )}
      </div>
    </div>
  )
}

function RegistrationForm({ event, runs }: { event: EventSummary; runs: EventSummary[] }) {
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
  const [draft] = useState<Partial<{ name: string; phone: string; distance: Choice; emergency: string; agreed: boolean; ranBefore: boolean }>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(draftKey) ?? '{}')
    } catch {
      return {}
    }
  })
  const [name, setName] = useState(draft.name ?? session?.name ?? '')
  const [phone, setPhone] = useState(draft.phone ?? session?.phone ?? '')
  // What this run offers, longest first (any of 15 / 10 / 5 / 3 KM), plus the warm-up when the admin added one.
  const choices: Choice[] = [...inOrder(event.distances), ...(event.warmupKm ? (['warmup'] as const) : [])]
  const [distance, setDistance] = useState<Choice | null>(
    draft.distance && choices.includes(draft.distance) ? draft.distance : choices.length === 1 ? choices[0] : null,
  )
  const kmOf = (c: Choice) => (c === 'warmup' ? (event.warmupKm ?? 0) : c)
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
  // The page re-checks the run every 30s; refusedAs covers an admin closing it (or the last
  // spot going) in between, when Register Now comes back refused: 'soldout' if that's why.
  const [refusedAs, setRefusedAs] = useState<'closed' | 'soldout' | null>(null)
  const refusedAsClosed = refusedAs !== null
  const full = !!event.full || refusedAs === 'soldout'
  const closed = event.registrationOpen === false || full || refusedAsClosed
  const locked = closed && invite !== 'valid' && !done
  const showPay = !locked && !done && entry !== undefined

  const errors = {
    name: name.trim().length < 2 ? 'Enter your full name' : '',
    phone: phone.length !== 10 ? 'Enter a 10-digit phone number' : '',
    distance: !distance ? `Choose ${choices.length > 1 ? 'one: ' : ''}${choices.map((c) => kmLabel(kmOf(c), c === 'warmup')).join(', ')}` : '',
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
      km: kmOf(distance),
      warmup: distance === 'warmup',
      proof: free ? null : proof,
      ranBefore,
      inviteId: invite === 'valid' && inviteId ? inviteId : undefined,
    })
    setBusy(false)
    if (res.ok) {
      registeredHere.current = true
      // Read it back for the check-in code (a free run shows its QR straight away).
      setEntry(
        (await fetchMyEntry(session.uid, event.id)) ?? {
          km: kmOf(distance),
          warmup: distance === 'warmup',
          status: 'pending',
          checkinCode: null,
          attendedAt: null,
        },
      )
      return setDone(true)
    }
    if (res.error === 'already') {
      setAlready(true)
      setEntry((await fetchMyEntry(session.uid, event.id)) ?? null)
      return setDone(true)
    }
    if (res.error === 'invite-used') setInvite('used')
    // Shows the "Sold out" screen if the last spot just went, else "Registrations closed".
    if (res.error === 'closed') return setRefusedAs((await isSoldOut(event.id)) ? 'soldout' : 'closed')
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
        {/* Just "Run. Meet. Connect." here; Home and the footer keep the full tagline. */}
        <PageHeaderBand eyebrow={event.title} title="Registration" description={taglineParts[0]} />
        <section className="bg-band pb-16 md:pb-28">
          {runs.length > 1 && <RunPicker runs={runs} current={event} />}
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
            {/* flex gap, not space-y-6: the live (SketchXFlow) build turns space-y-* into an invalid
                rule, which left the event and Pay cards touching on phones. */}
            <aside className={cx('col-span-12 flex flex-col gap-6 md:col-span-5', !done && 'md:sticky md:top-24')}>
              {done ? (
                // Registered: the cover with just the run and its date, beside the race pass
                // (which has the rest). Home shows the same pair.
                <RegisteredCover event={event} />
              ) : (
              <div className="overflow-hidden rounded-2xl bg-page">
                <EventCarousel event={event} className="aspect-[var(--cover-ratio)] w-full" />
                <div className="p-6">
                  <p className="eyebrow text-faint">Register for</p>
                  <h2 className="mt-2 text-[30px] font-light leading-tight">{event.title}</h2>
                  <p className="mt-2 text-[15px] text-muted">{when}</p>
                  <MapLink href={mapLink(event)} className="mt-2" />
                  <p className="mt-3 text-sm text-muted">
                    Starts in <span className="font-display font-semibold text-ink">{countdown.label}</span>
                    {/* No spots-left count: only admins see how many have registered. */}
                    {closed ? <> · {full ? 'Sold out' : 'Registrations closed'}</> : <> · Limited slots</>}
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
                <StepLabel>Pay</StepLabel>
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
                done ? 'relative flex flex-col justify-center overflow-hidden bg-night text-chalk' : 'bg-page',
              )}
            >
              {done ? (
                <RacePass
                  event={event}
                  km={entry?.km ?? (distance ? kmOf(distance) : null)}
                  warmup={entry ? entry.warmup : distance === 'warmup'}
                  status={entry?.status ?? 'pending'}
                  free={free}
                  already={already}
                  firstName={name.trim().split(/\s+/)[0] ?? ''}
                  countdown={countdown.label}
                  checkinCode={entry?.checkinCode}
                  attendedAt={entry?.attendedAt}
                />
              ) : entry === undefined ? (
                <p className="py-10 text-center text-sm text-muted">Checking your registration…</p>
              ) : invite === 'checking' && closed ? (
                <p className="py-10 text-center text-sm text-muted">Checking your invite…</p>
              ) : locked ? (
                <div className="animate-rise py-6">
                  <p className="eyebrow text-faint">{full ? 'Sold out' : 'Registrations closed'}</p>
                  <h2 className="mt-4 text-[28px] font-light leading-tight md:text-[36px]">
                    {full ? `${event.title} is sold out` : `Registrations for ${event.title} are closed`}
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
                      <span className="font-medium">You've been invited.</span> {full ? 'This run is sold out' : 'Registrations are closed'}, but the
                      organiser has saved you a spot. Register below.
                    </p>
                  )}
                  <StepLabel>Add your details</StepLabel>
                  <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
                    <TextField label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={show('name')} />
                    <PhoneField label="Phone number" value={phone} onChange={setPhone} error={show('phone')} />
                    <div>
                      <p className="mb-2 text-sm font-normal">Distance</p>
                      <div
                        role="radiogroup"
                        aria-label="Distance"
                        data-error={show('distance') ? '' : undefined}
                        className={cx(
                          'grid gap-3 rounded-lg',
                          choices.length === 3 ? 'grid-cols-3' : choices.length === 2 ? 'grid-cols-2' : 'grid-cols-1',
                          show('distance') && 'ring-2 ring-[#dc2626] ring-offset-4',
                        )}
                      >
                        {/* Each choice its own bordered tile, so they read as separate options even before
                            one is picked (like "Have you run with 7 AM RUN CLUB before?" below). The warm-up
                            reads "2 KM" with "Warm-up" under it, so three tiles fit half the form. */}
                        {choices.map((c) => (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={distance === c}
                            aria-label={kmLabel(kmOf(c), c === 'warmup')}
                            onClick={() => setDistance(c)}
                            className={cx(
                              'flex h-14 flex-col items-center justify-center rounded-lg border text-[15px] font-medium leading-tight transition-colors',
                              distance === c ? 'border-ink bg-ink text-page' : 'border-faint bg-band text-ink hover:border-ink hover:bg-pill',
                            )}
                          >
                            {kmOf(c)} KM
                            {c === 'warmup' && (
                              <span className={cx('mt-0.5 text-[11px] font-normal uppercase tracking-[0.12em]', distance === c ? 'text-page/70' : 'text-muted')}>
                                Warm-up
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                      {show('distance') && <p role="alert" className="mt-2 text-[13px] font-medium text-[#dc2626]">! {show('distance')}</p>}
                    </div>
                    <PhoneField label="Emergency contact number" value={emergency} onChange={setEmergency} error={show('emergency')} />
                  </div>

                  {!free && (
                    <div className="mt-10">
                      <StepLabel>Payment proof</StepLabel>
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
                            'min-h-14 rounded-lg border px-5 py-3 text-left text-[15px] transition-colors',
                            ranBefore === o.value ? 'border-ink bg-ink text-page' : 'border-faint bg-band text-ink hover:border-ink hover:bg-pill',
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
          {/* Builder credit between the registration cards and "Stay in the loop". */}
          <SketchXFlowBand className="mt-6 border-y md:mt-10" />
          <div className="container-site mt-6">
            <StayInTheLoop locked={locked} />
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
