import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { formatDay, mapLink, type Distance, type EventSummary, type Status } from '../data/site'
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

/** The left card once registered: the run's cover under a dark fade, with its title and date. */
export function RegisteredCover({ event }: { event: EventSummary }) {
  return (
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
  )
}

/**
 * What a registered runner sees: a dark "race pass" with their status, the run's details
 * on a ticket stub, and a live countdown. Sits in a dark card (`relative overflow-hidden bg-ink`).
 * `notch` is the page colour behind the card, so the ticket notches look cut out.
 */
export function RacePass({
  event,
  km,
  status,
  free,
  already,
  firstName,
  countdown,
  notch = 'bg-band',
  showHome = true,
}: {
  event: EventSummary
  km: Distance | null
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
        : // The send-confirmation email goes out when an admin verifies the payment. Naming the sender
          // helps runners find it; Gmail often files a new sender under Spam or Promotions.
          "We're checking your payment now. Once it's verified, your confirmation email will come from 7amrunclubmangalore@gmail.com. Can't find it? Look in Spam or Promotions and mark it \"Not spam\". Still nothing? Message the organiser on WhatsApp."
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
        <span aria-hidden="true" className={cx('absolute -left-9 -top-3 h-6 w-6 rounded-full md:-left-[52px]', notch)} />
        <span aria-hidden="true" className={cx('absolute -right-9 -top-3 h-6 w-6 rounded-full md:-right-[52px]', notch)} />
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
          {showHome && (
            <Link
              to="/"
              className="inline-flex h-12 items-center rounded-lg border border-page/30 px-6 text-[15px] font-medium text-page transition-colors hover:bg-page hover:text-ink"
            >
              Home
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
