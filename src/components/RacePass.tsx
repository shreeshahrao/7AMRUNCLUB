import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { formatDay, kmLabel, mapLink, type EventSummary, type Status } from '../data/site'
import { useImageRatio } from '../lib/hooks'
import { fetchMyEntry, watchMyEntry, type MyEntry } from '../lib/registrations'
import { cx } from './ui'

const formatTime = (hhmm: string) =>
  new Date(`2000-01-01T${hhmm}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/**
 * This runner's registration for a run: undefined while looking, null when there is none.
 * Live, so "Payment under review" turns into "Confirmed" as soon as an admin verifies it.
 */
export function useMyEntry(uid: string | undefined, eventId: string | undefined) {
  const [entry, setEntry] = useState<MyEntry | null | undefined>(uid && eventId ? undefined : null)
  useEffect(() => {
    if (!uid || !eventId) return setEntry(null)
    let live = true
    const load = () =>
      fetchMyEntry(uid, eventId).then((found) => {
        if (!live) return
        // A failed re-check returns null; never let that hide a registration already shown.
        setEntry((prev) => found ?? prev ?? null)
      })
    load()
    const stop = watchMyEntry(uid, load)
    return () => {
      live = false
      stop()
    }
  }, [uid, eventId])
  return entry
}

/**
 * The whole cover poster, never cropped: shown at its own shape, with a blurred copy filling any
 * space around it. Posters carry their own text, so nothing is laid over them.
 */
export function WholeCover({
  src,
  alt,
  className,
  imgClassName,
}: {
  src: string
  alt: string
  className?: string
  /** Extra classes for the poster itself, e.g. a hover zoom on the Previous runs tiles. */
  imgClassName?: string
}) {
  return (
    <div style={{ '--cover-ratio': useImageRatio(src) } as CSSProperties} className={cx('relative overflow-hidden bg-night', className)}>
      <img src={src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
      <img src={src} alt={alt} className={cx('absolute inset-0 h-full w-full object-contain', imgClassName)} />
    </div>
  )
}

const arrowCls =
  'absolute top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-night/60 text-chalk backdrop-blur-sm transition-colors hover:bg-night/85 focus-visible:outline-2 focus-visible:outline-chalk'

/**
 * The cover, then any more images the admin added, as a swipeable carousel. Each image is shown
 * whole (WholeCover). With only a cover it is just the cover: no arrows or dots.
 */
export function EventCarousel({ event, className }: { event: EventSummary; className?: string }) {
  const images = [event.cover, ...(event.gallery ?? [])]
  const [at, setAt] = useState(0)
  const [touchX, setTouchX] = useState<number | null>(null)
  const n = images.length
  const i = Math.min(at, n - 1) // the admin may have removed images since
  // The frame follows the image on show, so a 9:16 or 3:4 poster isn't boxed into a landscape one.
  const ratio = useImageRatio(images[i])
  if (n === 1) return <WholeCover src={event.cover} alt={`Cover for ${event.title}`} className={className} />
  const go = (d: number) => setAt((i + d + n) % n)
  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={`${event.title} images`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1)
        if (e.key === 'ArrowRight') go(1)
      }}
      onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX === null) return
        const dx = e.changedTouches[0].clientX - touchX
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
        setTouchX(null)
      }}
      style={{ '--cover-ratio': ratio } as CSSProperties}
      className={cx('relative overflow-hidden bg-night outline-none', className)}
    >
      {images.map((src, k) => (
        <div
          key={src}
          aria-hidden={k !== i}
          className={cx('absolute inset-0 transition-opacity duration-500', k === i ? 'opacity-100' : 'pointer-events-none opacity-0')}
        >
          <WholeCover src={src} alt={k === 0 ? `Cover for ${event.title}` : `${event.title}, image ${k + 1} of ${n}`} className="h-full w-full" />
        </div>
      ))}
      <button type="button" aria-label="Previous image" onClick={() => go(-1)} className={cx(arrowCls, 'left-3')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button type="button" aria-label="Next image" onClick={() => go(1)} className={cx(arrowCls, 'right-3')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-1.5">
        {images.map((src, k) => (
          <button
            key={src}
            type="button"
            aria-label={`Show image ${k + 1} of ${n}`}
            aria-current={k === i}
            onClick={() => setAt(k)}
            className={cx('h-1.5 rounded-full transition-all', k === i ? 'w-5 bg-chalk' : 'w-1.5 bg-chalk/50 hover:bg-chalk/80')}
          />
        ))}
      </div>
    </div>
  )
}

/** The left card once registered: the whole cover poster, then the run's title and date under it. */
export function RegisteredCover({ event }: { event: EventSummary }) {
  return (
    <div className="relative flex h-full min-h-[340px] flex-col overflow-hidden rounded-2xl bg-night text-chalk">
      {/* The poster's own shape on every screen, so a 9:16 or 3:4 cover is never letterboxed. */}
      <EventCarousel event={event} className="aspect-[var(--cover-ratio)] w-full" />
      <div className="relative flex flex-col p-6 md:p-8">
        <p className="eyebrow text-chalk/60">You're registered for</p>
        <h2 className="mt-3 text-[36px] font-light leading-[1.05] md:text-[44px]">{event.title}</h2>
        <p className="mt-5 inline-flex items-center gap-2 self-start rounded-full border border-chalk/30 bg-night/30 px-4 py-1.5 font-display text-sm font-semibold tracking-wide backdrop-blur-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          {formatDay(event.date)}
        </p>
      </div>
    </div>
  )
}

/**
 * What a registered runner sees: a dark "race pass" with their status, the run's details
 * on a ticket stub, and a live countdown. Sits in a dark card (`relative overflow-hidden bg-night`).
 * `notch` is the page colour behind the card, so the ticket notches look cut out.
 */
export function RacePass({
  event,
  km,
  warmup = false,
  status,
  free,
  already,
  firstName,
  countdown,
  notch = 'bg-band',
  showHome = true,
}: {
  event: EventSummary
  km: number | null
  /** They chose the run's warm-up (km is then the warm-up's length). */
  warmup?: boolean
  status: Status
  free: boolean
  already: boolean
  firstName: string
  countdown: string
  notch?: string
  showHome?: boolean
}) {
  const badge =
    status === 'verified'
      ? { text: 'Confirmed', cls: 'bg-chalk text-night', dot: 'bg-night' }
      : status === 'rejected'
        ? { text: 'Payment not accepted', cls: 'border border-[#f87171]/60 text-[#fca5a5]', dot: 'bg-[#f87171]' }
        : free
          ? { text: 'Free entry', cls: 'border border-chalk/30 text-chalk', dot: 'bg-chalk' }
          : { text: 'Payment under review', cls: 'border border-chalk/30 text-chalk', dot: 'bg-chalk animate-pulse' }
  const note =
    status === 'rejected'
      ? "We couldn't match your payment. Contact the organiser on WhatsApp."
      : status === 'verified' || free
        ? 'See you at the start line.'
        : // The send-confirmation email goes out when an admin verifies the payment; Gmail often files a
          // new sender under Spam or Promotions.
          "We're checking your payment now. Once it's verified, we'll send you a confirmation email. Can't find it? Look in Spam or Promotions and mark it \"Not spam\". Still nothing? Message the organiser on WhatsApp."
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
    { label: 'Distance', value: km ? kmLabel(km, warmup) : '—' },
    { label: 'Date', value: formatDay(event.date) },
    { label: 'Start', value: formatTime(event.startTime) },
    { label: 'Meeting point', value: event.meetingPoint },
  ]

  return (
    <div className="animate-rise">
      {/* Faint club mark behind the pass. */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-10 select-none font-script text-[160px] leading-none text-chalk/[0.06]">
        7AM
      </span>

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow text-chalk/50">Race pass</p>
        <span className={cx('inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium', badge.cls)}>
          <span aria-hidden="true" className={cx('h-1.5 w-1.5 rounded-full', badge.dot)} />
          {badge.text}
        </span>
      </div>

      <h2 className="relative mt-8 text-[40px] font-light leading-[1.05] md:text-[52px]">
        {heading}
      </h2>
      <p className="relative mt-3 text-[15px] text-chalk/70">
        {lead} <span className="text-chalk">{event.title}</span>{leadEnd} {note}
      </p>

      {/* Ticket stub: a perforated line with notches cut into the card's edges. */}
      <div className="relative my-8 border-t border-dashed border-chalk/25">
        <span aria-hidden="true" className={cx('absolute -left-9 -top-3 h-6 w-6 rounded-full md:-left-[52px]', notch)} />
        <span aria-hidden="true" className={cx('absolute -right-9 -top-3 h-6 w-6 rounded-full md:-right-[52px]', notch)} />
      </div>

      <dl className="relative grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
        {details.map((d) => (
          <div key={d.label} className="min-w-0">
            <dt className="text-[11px] uppercase tracking-[0.18em] text-chalk/50">{d.label}</dt>
            <dd className="mt-1.5 break-words font-display text-[17px] font-semibold leading-snug">{d.value}</dd>
          </div>
        ))}
      </dl>
      <a
        href={mapLink(event)}
        target="_blank"
        rel="noreferrer"
        className="relative mt-4 inline-flex items-center gap-1.5 text-sm text-chalk/80 underline-offset-4 hover:text-chalk hover:underline"
      >
        Directions on Google Maps <span aria-hidden="true">↗</span>
      </a>

      <div className="relative mt-8 flex flex-col gap-6 rounded-xl bg-chalk/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-chalk/50">Starts in</p>
          <p className="mt-1 font-display text-[26px] font-semibold leading-none">{countdown}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/profile"
            className="inline-flex h-12 items-center gap-2 rounded-lg bg-chalk px-6 text-[15px] font-medium text-night transition-transform hover:-translate-y-0.5"
          >
            My profile <span aria-hidden="true">→</span>
          </Link>
          {showHome && (
            <Link
              to="/"
              className="inline-flex h-12 items-center rounded-lg border border-chalk/30 px-6 text-[15px] font-medium text-chalk transition-colors hover:bg-chalk hover:text-night"
            >
              Home
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
