import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Footer, Nav } from '../components/SiteChrome'
import { FormBanner, PhoneField, TextField } from '../components/forms'
import { Button, ButtonLink, Chip, PageHeaderBand, PhotoVeil, cx } from '../components/ui'
import {
  batchLabel,
  formatDay,
  instagramUrl,
  payment,
  whatsappCommunityUrl,
  stayTunedCover,
  tagline,
  type Distance,
  type EventSummary,
} from '../data/site'
import { useUpcomingEvent } from '../lib/events'
import { useCountdown } from '../lib/hooks'
import { fetchMyInvites, submitRegistration } from '../lib/registrations'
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
          className={cx(
            'flex h-28 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-sm transition-colors',
            drag ? 'border-ink bg-band' : 'border-faint hover:border-ink',
            error && 'border-ink',
          )}
        >
          <span>↑ Drag your payment screenshot here, or browse</span>
          <span className="text-xs text-faint">JPG, PNG, WebP or HEIC · up to 5 MB</span>
        </button>
      )}
      {(error || tooBig) && (
        <p role="alert" className="mt-2 text-[13px] font-normal">
          ! {tooBig ? 'That file is over 5 MB. Choose a smaller screenshot.' : error}
        </p>
      )}
    </div>
  )
}

/** Where runners hear about the next run first. Both open in a new tab. */
function CommunityLinks() {
  return (
    <div className="flex flex-wrap gap-3">
      <ButtonLink to={instagramUrl} variant="outline">
        View Instagram
      </ButtonLink>
      <ButtonLink to={whatsappCommunityUrl} arrow>
        Join WhatsApp Community
      </ButtonLink>
    </div>
  )
}

/** Same card as Home's Upcoming Event while the admin hasn't published the next run. */
function StayTuned() {
  return (
    <div className="grid grid-cols-12 overflow-hidden rounded-2xl border border-line bg-page shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
      <div className="relative col-span-5 bg-band">
        <img src={stayTunedCover} alt="The 7AM Run Club crew" className="h-full min-h-[440px] w-full object-cover" />
        <PhotoVeil />
      </div>
      <div className="col-span-7 flex flex-col p-10">
        <p className="font-display text-[28px] font-semibold leading-tight">Stay Tuned for Upcoming Events</p>
        <p className="mt-2 text-[15px] text-muted">The next run will be announced here soon. Every run starts at 7.</p>
        <div className="mt-8 flex items-center justify-between rounded-lg bg-band px-5 py-4">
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
  const upiLink = `upi://pay?pa=${payment.upiId}&pn=${encodeURIComponent(payment.payee)}&am=${event.feeInr}&cu=INR`
  const when = `${formatDay(event.date)} · ${formatTime(event.startTime)} · ${event.meetingPoint}`
  const [name, setName] = useState(session?.name ?? '')
  const [phone, setPhone] = useState(session?.phone ?? '')
  const [distance, setDistance] = useState<Distance | null>(event.distances.length === 1 ? event.distances[0] : null)
  const [emergency, setEmergency] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [ranBefore, setRanBefore] = useState<boolean | null>(null) // "Have you run with 7 AM RUN CLUB before?"
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [already, setAlready] = useState(false)
  const [banner, setBanner] = useState('')
  const spotsLeft = event.maxRunners ? Math.max(0, event.maxRunners - event.registered - (done && !already ? 1 : 0)) : null

  // An admin can invite this runner (Admin → Event → Invite runners): it lets them in
  // while the run is closed or full, and is found on their account — there's no link.
  const [inviteId, setInviteId] = useState<string | null>(null)
  const [invite, setInvite] = useState<'checking' | 'valid' | 'none' | 'used'>('checking')
  useEffect(() => {
    if (!session || !event.id) return setInvite('none')
    let live = true
    fetchMyInvites(session.uid).then((mine) => {
      if (!live) return
      const found = mine.find((i) => i.eventId === event.id)
      setInviteId(found?.id ?? null)
      setInvite(found ? 'valid' : 'none')
    })
    return () => {
      live = false
    }
  }, [session, event.id])
  const full = event.maxRunners !== null && event.registered >= event.maxRunners
  const closed = event.registrationOpen === false || full
  const locked = closed && invite !== 'valid' && !done

  const errors = {
    name: name.trim().length < 2 ? 'Enter your full name' : '',
    phone: phone.length !== 10 ? 'Enter a 10-digit phone number' : '',
    distance: !distance ? 'Choose 5 KM or 3 KM' : '',
    emergency:
      emergency.length !== 10 ? 'Enter a 10-digit emergency contact' : emergency === phone ? "Emergency contact can't be your own number" : '',
    proof: !proof ? 'Upload your payment screenshot' : '',
    ranBefore: ranBefore === null ? 'Tell us if you have run with us before' : '',
  }
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : '')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    setBanner('')
    if (Object.values(errors).some(Boolean) || !agreed || !proof || !distance || ranBefore === null || !session || !event.id) return
    setBusy(true)
    const res = await submitRegistration({
      eventId: event.id,
      uid: session.uid,
      fullName: name,
      phone,
      emergency,
      km: distance,
      proof,
      ranBefore,
      inviteId: invite === 'valid' && inviteId ? inviteId : undefined,
    })
    setBusy(false)
    if (res.ok) return setDone(true)
    if (res.error === 'already') {
      setAlready(true)
      return setDone(true)
    }
    if (res.error === 'invite-used') setInvite('used')
    setBanner(
      res.error === 'closed'
        ? 'Registrations for this run are closed or it is full.'
        : res.error === 'invite-used'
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
        <PageHeaderBand eyebrow={`${event.title} — Batch ${batchLabel(event.batch)}`} title="Registration" description={tagline} />
        <section className="bg-band pb-28">
          {/* The admin's announcement, exactly as typed (line breaks and emoji kept). */}
          {event.details?.trim() && (
            <div className="container-site mb-6">
              <div className="rounded-2xl bg-page p-10">
                <p className="eyebrow text-faint">About this run</p>
                <p className="mt-5 max-w-[760px] whitespace-pre-line break-words text-[17px] leading-8">{event.details.trim()}</p>
              </div>
            </div>
          )}
          <div className="container-site grid grid-cols-12 items-start gap-6">
            {/* Left: event + payment */}
            <aside className="sticky top-24 col-span-5 space-y-6">
              <div className="overflow-hidden rounded-2xl bg-page">
                <img src={event.cover} alt={`Cover for ${event.title}`} className="aspect-[4/3] w-full object-cover" />
                <div className="p-6">
                  <p className="eyebrow text-faint">Register for</p>
                  <h2 className="mt-2 text-[30px] font-light leading-tight">{event.title}</h2>
                  <p className="mt-2 text-[15px] text-muted">{when}</p>
                  <p className="mt-3 text-sm text-muted">
                    Starts in <span className="font-display font-semibold text-ink">{countdown.label}</span>
                    {closed ? (
                      <> · {full ? 'Full' : 'Registrations closed'}</>
                    ) : (
                      spotsLeft !== null && (
                        <>
                          {' '}
                          · <span className="font-display font-semibold text-ink">{spotsLeft}</span> spots left
                        </>
                      )
                    )}
                  </p>
                </div>
              </div>
              {/* No point showing how to pay when nobody can register. */}
              {!locked && <div className="rounded-2xl bg-page p-6">
                <StepLabel n={2}>Pay</StepLabel>
                <div className="flex items-center gap-6">
                  <div className="rounded-lg border border-line p-3">
                    <QRCodeSVG value={upiLink} size={152} fgColor="#2b2b2b" bgColor="#ffffff" />
                  </div>
                  <div>
                    <p className="text-[15px]">
                      Pay <span className="font-display text-[28px] font-semibold">₹{event.feeInr}</span>
                    </p>
                    <p className="mt-1 text-sm text-faint">Scan with any UPI app</p>
                    <p className="mt-1 text-sm text-faint">UPI: {payment.upiId}</p>
                    <a href={upiLink} className="mt-3 inline-block text-sm underline underline-offset-4">
                      Open in UPI app
                    </a>
                  </div>
                </div>
              </div>}
              <div className="rounded-2xl bg-page p-6">
                <p className="eyebrow mb-4 text-faint">Stay in the loop</p>
                <CommunityLinks />
              </div>
            </aside>

            {/* Right: form */}
            <div className="col-span-7 rounded-2xl bg-page p-10">
              {done ? (
                <div className="animate-rise py-6">
                  <svg width="56" height="56" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                    <circle cx="24" cy="24" r="23" stroke="#2b2b2b" strokeWidth="1.5" />
                    <path d="M15 24.5l6 6 12-13" stroke="#2b2b2b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <h2 className="mt-6 text-[36px] font-light leading-tight">
                    {already ? "You're already registered for" : "You're registered for"} {event.title}
                  </h2>
                  <p className="mt-3 text-[15px] text-muted">{already ? when : `${distance} KM · ${when}`}</p>
                  <div className="mt-5">
                    <Chip>Payment under review</Chip>
                  </div>
                  <div className="mt-10 flex gap-3">
                    <ButtonLink to="/profile" arrow>
                      Go to my profile
                    </ButtonLink>
                    <ButtonLink to="/" variant="outline">
                      Back to home
                    </ButtonLink>
                  </div>
                </div>
              ) : invite === 'checking' && closed ? (
                <p className="py-10 text-center text-sm text-muted">Checking your invite…</p>
              ) : locked ? (
                <div className="animate-rise py-6">
                  <p className="eyebrow text-faint">{full ? 'Run full' : 'Registrations closed'}</p>
                  <h2 className="mt-4 text-[36px] font-light leading-tight">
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
                  <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                    <TextField label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={show('name')} />
                    <PhoneField label="Phone number" value={phone} onChange={setPhone} error={show('phone')} />
                    <div>
                      <p className="mb-2 text-sm font-normal">Distance</p>
                      <div role="radiogroup" aria-label="Distance" className="relative grid h-14 grid-cols-2 rounded-lg bg-band p-1">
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
                      {show('distance') && <p className="mt-2 text-[13px] font-normal">! {show('distance')}</p>}
                    </div>
                    <PhoneField label="Emergency contact number" value={emergency} onChange={setEmergency} error={show('emergency')} />
                  </div>

                  <div className="mt-10">
                    <StepLabel n={3}>Payment proof</StepLabel>
                    <ProofUpload file={proof} onFile={setProof} error={show('proof')} />
                  </div>

                  <div className="mt-8">
                    <p className="mb-3 text-sm font-normal">Have you run with 7 AM RUN CLUB before?</p>
                    <div role="radiogroup" aria-label="Have you run with 7 AM RUN CLUB before?" className="grid grid-cols-2 gap-3">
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
                    {show('ranBefore') && <p className="mt-2 text-[13px] font-normal">! {show('ranBefore')}</p>}
                  </div>

                  <label className="mt-8 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-muted">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer appearance-none rounded border-[1.5px] border-ink bg-page bg-center bg-no-repeat checked:bg-ink checked:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22><path d=%22M4 8.5l2.5 2.5L12 5.5%22 stroke=%22white%22 stroke-width=%221.8%22 fill=%22none%22 stroke-linecap=%22round%22/></svg>')]"
                    />
                    <span>{WAIVER}</span>
                  </label>

                  <div className="mt-8">
                    {submitted && Object.values(errors).some(Boolean) && <FormBanner>Fix the highlighted fields to finish registering.</FormBanner>}
                    {banner && <FormBanner>{banner}</FormBanner>}
                    <Button type="submit" arrow={!busy} disabled={!agreed || busy} className="w-full">
                      {busy ? 'Registering…' : 'Register Now'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
