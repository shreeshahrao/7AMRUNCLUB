import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { InviteBanner } from '../components/InviteBanner'
import { EventCarousel, RacePass, RegisteredCover, WholeCover, useMyEntry } from '../components/RacePass'
import { RunDateStrip, runDays } from '../components/RunDates'
import { SketchXFlowBand } from '../components/SketchXFlowCredit'
import { Footer, Nav } from '../components/SiteChrome'
import { ButtonLink, Chip, PhotoVeil, Reveal, SectionHeader, cx } from '../components/ui'
import {
  distancesLabel,
  formatDay,
  inOrder,
  mapLink,
  formatLongDate,
  instagramUrl,
  stravaUrl,
  whatsappCommunityUrl,
  taglineParts,
  type EventSummary,
  type Photo,
} from '../data/site'
import { usePreviousEvents, useSitePhotos, useStayTunedCover } from '../lib/content'
import { useUpcomingEvents } from '../lib/events'
import { useCountUp, useCountdown, useInView, useMediaQuery } from '../lib/hooks'
import type { MyEntry } from '../lib/registrations'
import { useSession } from '../lib/session'

/** The admin's posted run: undefined while loading, null when nothing is posted. */
type Upcoming = EventSummary | null | undefined

const startsAt = (e: EventSummary) => new Date(`${e.date}T${e.startTime}:00`)
/** Open for registration: the admin's switch is on and there's room left. */
const isOpen = (e: EventSummary) => e.registrationOpen !== false && !e.full
const formatTime = (hhmm: string) =>
  new Date(`2000-01-01T${hhmm}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

function NextRunCountdown({ event }: { event: EventSummary }) {
  const countdown = useCountdown(startsAt(event))
  if (countdown.done) return null
  return (
    <p className="mt-4 flex animate-rise items-center gap-3 [animation-delay:1.7s]">
      <span className="text-[13px] font-normal uppercase tracking-[0.2em] text-white/80">Next run</span>
      <span className="text-white/80">·</span>
      <span className="font-display text-lg font-semibold">Starts in {countdown.label}</span>
    </p>
  )
}

/** Cycles through `count` items every `ms`, pausing while `paused` is true. */
function useAutoplay(count: number, ms: number, paused: boolean) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (paused || count < 2) return
    const id = window.setTimeout(() => setI((v) => (v + 1) % count), ms)
    return () => window.clearTimeout(id)
  }, [i, count, ms, paused])
  return [i, setI] as const
}

function CrossfadePhotos({ photos, className }: { photos: Photo[]; className?: string }) {
  const [rawActive] = useAutoplay(photos.length, 6000, false)
  const active = photos.length ? rawActive % photos.length : 0
  return (
    <div className={cx('absolute inset-0 overflow-hidden', className)}>
      {photos.map((p, i) => (
        <div
          key={`${i}-${p.src}`}
          className={cx('absolute inset-0 transition-opacity duration-[1200ms]', i === active ? 'opacity-100' : 'opacity-0')}
          style={{ '--pos': p.position ?? 'center' } as CSSProperties}
        >
          {/* The photo fills the whole hero on every screen (no blurred fill around it on phones),
              anchored on the focus set in Admin → Media. */}
          <img
            src={p.src}
            alt={p.alt}
            className={cx(
              'absolute inset-0 h-full w-full object-cover [object-position:var(--pos)] [transform-origin:var(--pos)]',
              i === active && 'animate-kenburns',
            )}
          />
        </div>
      ))}
    </div>
  )
}

/** anyOpen: some upcoming run (not necessarily the soonest) is taking registrations. */
function Hero({ upcoming, anyOpen }: { upcoming: Upcoming; anyOpen: boolean }) {
  // Edited in Admin → Media. Phones get their own (portrait) photos when there are any;
  // only one set is rendered, so a device never downloads the other set.
  const wide = useSitePhotos('hero')
  const tall = useSitePhotos('hero_mobile')
  const isPhone = useMediaQuery('(max-width: 767px)')
  const heroPhotos = isPhone && tall.length ? tall : wide
  return (
    // Phones: text at the bottom, under the photo. Wider screens: centred over it.
    <section className="relative flex min-h-screen-640 items-end justify-center overflow-hidden bg-band pb-24 pt-32 md:min-h-screen-760 md:items-center md:py-32">
      <CrossfadePhotos photos={heroPhotos} />
      {/* Even 30% dark layer over the whole photo, so the white title and buttons stand out (replaces the white veil). */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/30" />
      {/* A light shade behind the white menu bar, so it stays readable over bright sky. */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/45 to-transparent" />
      {/* Phones: the title sits low on the photo, so darken just the bottom for the white text. */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[60%] bg-gradient-to-t from-black/60 via-black/25 to-transparent md:hidden" />
      {/* White text over the photos; the soft shadow keeps it readable on light walls and sky. */}
      <div className="relative flex flex-col items-center px-6 text-center text-white [text-shadow:0_2px_16px_rgba(0,0,0,0.55),0_1px_3px_rgba(0,0,0,0.35)]">
        <h1 className="font-script font-normal leading-[0.78]">
          <span className="sr-only">7AM Run Club</span>
          <span aria-hidden="true" className="block -rotate-[8deg] animate-write text-[4.25rem] md:text-[6rem] lg:text-[8rem] xl:text-[9.5rem]">
            7AM
          </span>
          <span
            aria-hidden="true"
            className="block -translate-y-2 translate-x-[12%] -rotate-[8deg] animate-write text-[3.75rem] [animation-delay:1.1s] md:text-[5rem] lg:text-[6.5rem] xl:text-[8rem]"
          >
            Run Club
          </span>
        </h1>
        <p className="mt-6 animate-rise text-lg font-medium [animation-delay:1.6s] md:mt-10 md:text-xl">
          {/* Phones: "Your pace. Your people." on its own line; one line from md up. */}
          <span className="block md:inline">{taglineParts[0]}</span>{' '}
          <span className="block md:inline">{taglineParts[1]}</span>
        </p>
        {upcoming && <NextRunCountdown event={upcoming} />}
        <div className="mt-8 animate-rise [animation-delay:1.8s] [text-shadow:none]">
          <ButtonLink to="#upcoming" variant="pill">
            {anyOpen ? 'Register for the next run' : 'Next run details'}
          </ButtonLink>
        </div>
      </div>
      <a
        href="#moments"
        className="absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-white transition-opacity [text-shadow:0_1px_8px_rgba(0,0,0,0.7)] hover:opacity-80"
      >
        Scroll to explore
        <svg className="animate-bob" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </a>
    </section>
  )
}

function RoundButton({ dir, onClick, what = 'moment' }: { dir: 'prev' | 'next'; onClick: () => void; what?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 'prev' ? `Previous ${what}` : `Next ${what}`}
      className="flex h-12 w-12 items-center justify-center rounded-full border border-ink text-ink transition-colors hover:bg-ink hover:text-page"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className={dir === 'prev' ? 'rotate-180' : ''}>
        <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

/** "01 · Moments": a carousel of large photos, never a list of rows. */
function Moments() {
  const homeCarousel = useSitePhotos('home_carousel') // edited in Admin → Media
  const [paused, setPaused] = useState(false)
  const n = homeCarousel.length
  const [rawActive, setActive] = useAutoplay(n, 5000, paused)
  // The list can shrink after an edit; keep the index inside it.
  const active = n ? rawActive % n : 0
  const next = n ? (active + 1) % n : 0
  if (n === 0) return null
  const pad = (v: number) => String(v).padStart(2, '0')
  return (
    <section id="moments" className="bg-page pt-16 md:pt-28">
      <div className="container-site">
        <SectionHeader
          eyebrow="01 · Moments"
          title="Run. Meet. Connect."
          aside={
            <div className="flex gap-3">
              <RoundButton dir="prev" onClick={() => setActive((active - 1 + n) % n)} />
              <RoundButton dir="next" onClick={() => setActive(next)} />
            </div>
          }
        />
        <Reveal
          className="grid grid-cols-12 items-start gap-6"
          as="div"
        >
          <figure
            className="col-span-12 md:col-span-8"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <div className="relative aspect-video overflow-hidden rounded-xl bg-band">
              {homeCarousel.map((p, i) =>
                p.fit === 'contain' ? (
                  // Tall photo: show it whole over a blurred, dimmed copy that fills the sides.
                  <div
                    key={`${i}-${p.src}`}
                    className={cx('absolute inset-0 transition-opacity duration-700', i === active ? 'opacity-100' : 'opacity-0')}
                  >
                    <img src={p.src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-75" />
                    <img src={p.src} alt={p.alt} className="relative h-full w-full object-contain" />
                  </div>
                ) : (
                  <img
                    key={`${i}-${p.src}`}
                    src={p.src}
                    alt={p.alt}
                    style={{ objectPosition: p.position }}
                    className={cx(
                      'absolute inset-0 h-full w-full object-cover transition-opacity duration-700',
                      i === active ? 'animate-kenburns opacity-100' : 'opacity-0',
                    )}
                  />
                ),
              )}
              <PhotoVeil />
            </div>
            <figcaption className="mt-4 flex items-center justify-between text-sm">
              <span>{homeCarousel[active].caption}</span>
              <span className="text-eyebrow">
                {pad(active + 1)} / {pad(n)}
              </span>
            </figcaption>
            <div className="mt-4 flex gap-2" aria-hidden="true">
              {homeCarousel.map((p, i) => (
                <span
                  key={`${i}-${p.src}`}
                  className={cx('h-1.5 rounded-full transition-all duration-300', i === active ? 'w-6 bg-ink' : 'w-1.5 bg-line')}
                />
              ))}
            </div>
          </figure>
          <button
            type="button"
            onClick={() => setActive(next)}
            aria-label={`Next: ${homeCarousel[next].caption}`}
            // The "next photo" peek only fits beside the main photo on wider screens.
            className="col-span-4 mt-6 hidden text-left opacity-60 transition-opacity hover:opacity-90 md:block"
          >
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-band">
              <img src={homeCarousel[next].src} alt="" className="h-full w-full object-cover" />
              <PhotoVeil />
            </div>
            <p className="mt-4 text-sm text-faint">{homeCarousel[next].caption}</p>
          </button>
        </Reveal>
      </div>
    </section>
  )
}

function PreviousEventCard({ event, index }: { event: EventSummary; index: number }) {
  const { ref, inView } = useInView<HTMLDivElement>()
  const runners = useCountUp(event.runners ?? 0, inView)
  return (
    <Reveal as="article" delay={index * 80} className="group">
      <div ref={ref} className="relative">
        {/* A landscape 4:3 tile whatever shape the cover is, so the row of past runs stays even;
            a portrait poster sits whole inside it rather than being cropped to a sliver. */}
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-band">
          <WholeCover
            src={event.cover}
            alt={event.title}
            className="absolute inset-0 h-full w-full"
            imgClassName="transition-transform duration-500 group-hover:scale-105"
          />
          <PhotoVeil />
        </div>
      </div>
      <p className="mt-6 text-xs font-normal uppercase tracking-[0.2em] text-faint">{formatLongDate(event.date)}</p>
      <h3 className="mt-2 text-2xl font-normal">{event.title}</h3>
      <div className="mt-3 flex items-center gap-2">
        {inOrder(event.distances).map((d) => (
          <Chip key={d}>{d} KM</Chip>
        ))}
        <span className="ml-1 text-sm text-faint">
          <span className="font-display font-semibold text-ink">{runners}</span> runners
        </span>
      </div>
    </Reveal>
  )
}

/**
 * "02 · Archive" as a sliding row: one card further every few seconds, back to the start after
 * the last. Swipe, or use ← → beside the title. It holds still while
 * someone is hovering, touching or tabbing through it, while it's off screen, and for people
 * who ask their device for less motion.
 */
function PreviousEvents() {
  const previousEvents = usePreviousEvents() // edited in Admin → Media
  const row = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState(false)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  // On screen right now (not once-only like useInView); re-attached once the events have loaded.
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = row.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [previousEvents.length])

  // Width of one card plus the gap: the distance between two snap points.
  const cardStep = () => {
    const el = row.current
    if (!el || !el.firstElementChild) return 0
    return (el.firstElementChild as HTMLElement).offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0')
  }

  // One card to the left or right; past either end, wrap to the other end.
  const step = useCallback((dir: 1 | -1) => {
    const el = row.current
    const card = cardStep()
    if (!el || !card) return
    const end = el.scrollWidth - el.clientWidth
    if (dir === 1 && el.scrollLeft >= end - 4) el.scrollTo({ left: 0, behavior: 'smooth' })
    else if (dir === -1 && el.scrollLeft <= 4) el.scrollTo({ left: end, behavior: 'smooth' })
    else el.scrollBy({ left: dir * card, behavior: 'smooth' })
  }, [])

  // The card in front (phones show it full size and the others smaller); follows every scroll.
  const [active, setActive] = useState(0)
  const onScroll = () => {
    const el = row.current
    const card = cardStep()
    if (el && card) setActive(Math.round(el.scrollLeft / card))
  }
  const goTo = (i: number) => row.current?.scrollTo({ left: i * cardStep(), behavior: 'smooth' })

  const moving = previousEvents.length > 1 && inView && !held && !reduceMotion
  useEffect(() => {
    if (!moving) return
    const id = window.setInterval(() => !document.hidden && step(1), 3500)
    return () => window.clearInterval(id)
  }, [moving, step])

  if (previousEvents.length === 0) return null
  return (
    <section className="bg-band py-16 md:py-28">
      <div className="container-site">
        <SectionHeader
          eyebrow="02 · Archive"
          title="Previous Events"
          aside={
            previousEvents.length > 1 && (
              <div className="flex gap-3">
                <RoundButton dir="prev" what="event" onClick={() => step(-1)} />
                <RoundButton dir="next" what="event" onClick={() => step(1)} />
              </div>
            )
          }
        />
        <div
          ref={row}
          // Cards snap into place; ~1.2 cards on phones (the next one peeks in), 2 on tablets, 3 from md.
          className="-mx-6 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-px-6 px-6 pb-2 [scrollbar-width:none] md:mx-0 md:scroll-px-0 md:px-0 [&::-webkit-scrollbar]:hidden"
          onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHeld(false)}
          onTouchStart={() => setHeld(true)}
          // After a swipe, pick up again a few seconds later.
          onTouchEnd={() => window.setTimeout(() => setHeld(false), 4000)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          onScroll={onScroll}
        >
          {previousEvents.map((e, i) => (
            <div
              key={`${e.batch}-${e.title}`}
              // Phones: the card in front is full size; the one peeking in on the right is smaller
              // and faded, and tapping it slides it to the front. Tablets and up: all the same size.
              onClick={() => i !== active && goTo(i)}
              className={cx(
                'w-[80%] shrink-0 snap-start transition-[scale,opacity] duration-500 ease-out-soft',
                'sm:w-[calc(50%-12px)] sm:scale-100 sm:cursor-auto sm:opacity-100 md:w-[calc((100%-48px)/3)]',
                i === active ? 'scale-100' : cx('scale-[0.86] cursor-pointer opacity-60', i > active ? 'origin-left' : 'origin-right'),
              )}
            >
              <PreviousEventCard event={e} index={i} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Same card, same type pattern, shown while the admin hasn't posted the next run. */
function StayTunedCard() {
  const cover = useStayTunedCover()
  return (
    <section id="upcoming" className="bg-page py-16 md:py-28">
      <div className="container-site">
        <SectionHeader eyebrow="03 · Upcoming Event" title="Next Run" />
        <Reveal className="grid grid-cols-12 overflow-hidden rounded-2xl border border-line bg-page shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
          <div className="relative col-span-12 bg-band md:col-span-5">
            {cover ? (
              <img src={cover} alt="The 7AM Run Club crew" className="h-full min-h-[240px] w-full object-cover md:min-h-[440px]" />
            ) : (
              <div className="h-full min-h-[240px] md:min-h-[440px]" />
            )}
            <PhotoVeil />
          </div>
          <div className="col-span-12 flex flex-col p-6 md:col-span-7 md:p-10">
            <p className="font-display text-[28px] font-semibold leading-tight">Stay Tuned for Next Run Details</p>
            <p className="mt-2 text-[15px] text-muted">The next run will be announced here soon. Keep an eye on this page.</p>
            <div className="mt-8 flex flex-col gap-1 rounded-lg bg-band px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-display text-[15px] font-semibold">Registrations open when the run is posted</p>
              <p className="text-xs uppercase tracking-[0.12em] text-faint">Coming soon</p>
            </div>
            <div className="mt-auto flex flex-wrap gap-3 pt-8">
              <ButtonLink to={instagramUrl} arrow>
                Follow on Instagram
              </ButtonLink>
              <ButtonLink to={stravaUrl} variant="outline">
                Join 7AM Strava Group
              </ButtonLink>
              <ButtonLink to="#moments" variant="outline">
                View Moments
              </ButtonLink>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/** Every open run, soonest first: one card each (a single run keeps its title as the heading). */
function UpcomingEvents({ runs }: { runs: EventSummary[] | undefined }) {
  // While loading, hold the card's space empty so neither version flashes in first.
  if (runs === undefined) {
    return (
      <section id="upcoming" aria-busy="true" className="bg-page py-16 md:py-28">
        <div className="container-site">
          <SectionHeader eyebrow="03 · Upcoming Event" title="Next Run" />
          <div className="min-h-[440px] animate-pulse rounded-2xl border border-line bg-band" />
        </div>
      </section>
    )
  }
  if (!runs.length) return <StayTunedCard />
  return <UpcomingByDate runs={runs} />
}

/** With runs on more than one day, a date strip picks the day; that day's run(s) show below. */
function UpcomingByDate({ runs }: { runs: EventSummary[] }) {
  const days = runDays(runs)
  const [picked, setPicked] = useState(days[0].date)
  // The picked day can drop out (its run ended or was unpublished): fall back to the soonest.
  const day = days.find((d) => d.date === picked) ?? days[0]
  const many = runs.length > 1
  return (
    <section id="upcoming" className="bg-page py-16 md:py-28">
      <div className="container-site">
        <SectionHeader eyebrow={many ? '03 · Upcoming Events' : '03 · Upcoming Event'} title={many ? 'Upcoming Runs' : runs[0].title} />
        {days.length > 1 && <RunDateStrip days={days} selected={day.date} onPick={setPicked} className="mb-8" />}
        {/* flex gap, not space-y-*: the live (SketchXFlow) build turns space-y-* into an invalid rule. */}
        <div className="flex flex-col gap-10 md:gap-14">
          {day.runs.map((e) => (
            <NextRunOrPass key={e.id} e={e} eyebrow={e.id === runs[0].id ? 'Next run' : 'Coming up'} />
          ))}
        </div>
      </div>
    </section>
  )
}

/** Registered runners see their race pass (as on Register); everyone else the run and Register Now. */
function NextRunOrPass({ e, eyebrow }: { e: EventSummary; eyebrow: string }) {
  const session = useSession()
  const entry = useMyEntry(session?.uid, e.id)
  if (!entry) return <NextRunCard e={e} eyebrow={eyebrow} />
  return <RegisteredRunCard e={e} entry={entry} firstName={session?.name.trim().split(/\s+/)[0] ?? ''} />
}

function RegisteredRunCard({ e, entry, firstName }: { e: EventSummary; entry: MyEntry; firstName: string }) {
  const countdown = useCountdown(startsAt(e))
  return (
    <Reveal className="grid grid-cols-12 items-stretch gap-6">
      <div className="col-span-12 md:col-span-5">
        <RegisteredCover event={e} />
      </div>
      <div className="relative col-span-12 flex flex-col justify-center overflow-hidden rounded-2xl bg-night p-6 text-chalk md:col-span-7 md:p-10">
        <RacePass
          event={e}
          km={entry.km}
          warmup={entry.warmup}
          status={entry.status}
          free={e.feeInr === 0}
          already={false}
          firstName={firstName}
          countdown={countdown.label}
          notch="bg-page"
          showHome={false}
          checkinCode={entry.checkinCode}
          attendedAt={entry.attendedAt}
        />
      </div>
    </Reveal>
  )
}

/**
 * The published run, styled like Registration's race pass: the whole cover poster with the title
 * and date under it, beside a dark panel with the details and a live countdown.
 */
function NextRunCard({ e, eyebrow }: { e: EventSummary; eyebrow: string }) {
  const countdown = useCountdown(startsAt(e))
  const full = !!e.full
  const open = isOpen(e)
  const badge = open
    ? { text: 'Registrations open', cls: 'bg-chalk text-night', dot: 'bg-night animate-pulse' }
    : { text: full ? 'Sold out' : 'Registrations closed', cls: 'border border-chalk/30 text-chalk', dot: 'bg-chalk/60' }
  const details = [
    { label: 'Start', value: formatTime(e.startTime) },
    { label: 'Distance', value: distancesLabel(e) }, // "5 KM · 3 KM · 2 KM Warm-up"
    { label: 'Registration amount', value: e.feeInr === 0 ? 'Free' : `₹${e.feeInr}` },
  ]

  return (
    <Reveal className="grid grid-cols-12 overflow-hidden rounded-2xl bg-night text-chalk shadow-[0_12px_40px_rgba(0,0,0,0.18)]">
      {/* The whole cover poster (never cropped), with the run and its date under it. */}
      <div className="relative col-span-12 flex flex-col md:col-span-5 md:min-h-[560px]">
        <EventCarousel event={e} className="aspect-[var(--cover-ratio)] w-full" />
        <div className="relative flex flex-col p-6 md:p-8">
          <p className="eyebrow text-chalk/60">{eyebrow}</p>
          <p className="mt-3 text-[34px] font-light leading-[1.05] md:text-[40px]">{e.title}</p>
          <p className="mt-5 inline-flex items-center gap-2 self-start rounded-full border border-chalk/30 bg-night/30 px-4 py-1.5 font-display text-sm font-semibold tracking-wide backdrop-blur-sm">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3.5" y="5" width="17" height="15" rx="2" stroke="currentColor" strokeWidth="1.6" />
              <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            {formatDay(e.date)}
          </p>
        </div>
      </div>

      {/* Details panel. */}
      <div className="relative col-span-12 flex flex-col overflow-hidden p-6 md:col-span-7 md:p-10">
        {/* Faint club mark, centred behind the details. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex select-none items-center justify-center whitespace-nowrap font-script text-[58px] leading-none text-chalk/[0.06] sm:text-[96px] md:text-[72px] lg:text-[94px] xl:text-[110px]"
        >
          7AM Run Club
        </span>
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <p className="eyebrow text-chalk/50">Upcoming event</p>
          <span className={cx('inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium', badge.cls)}>
            <span aria-hidden="true" className={cx('h-1.5 w-1.5 rounded-full', badge.dot)} />
            {badge.text}
          </span>
        </div>

        <p className="relative mt-8 font-display text-[36px] font-semibold leading-none md:text-[44px]">{formatDay(e.date)}</p>
        <p className="relative mt-3 text-[15px] text-chalk/70">
          {formatTime(e.startTime)} · Meet at <span className="text-chalk">{e.meetingPoint}</span>
        </p>
        <a
          href={mapLink(e)}
          target="_blank"
          rel="noreferrer"
          className="relative mt-2 inline-flex items-center gap-1.5 self-start text-sm text-chalk/80 underline-offset-4 hover:text-chalk hover:underline"
        >
          Directions on Google Maps <span aria-hidden="true">↗</span>
        </a>

        <div aria-hidden="true" className="relative my-8 border-t border-dashed border-chalk/25" />

        <dl className="relative grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3">
          {details.map((d) => (
            <div key={d.label} className="min-w-0">
              <dt className="text-[11px] uppercase tracking-[0.18em] text-chalk/50">{d.label}</dt>
              <dd className="mt-1.5 break-words font-display text-[17px] font-semibold leading-snug">{d.value}</dd>
            </div>
          ))}
        </dl>

        {/* A nudge while spots are still available. No counts: how many have registered isn't shown. */}
        {open && (
          <p className="relative mt-8 inline-flex items-center gap-2 self-start rounded-full bg-chalk/[0.08] px-4 py-2 text-sm font-medium">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
            </svg>
            Limited slots · Register soon
          </p>
        )}

        {/* Highlights appear only if the admin added them to this run. */}
        {!!e.highlights?.length && (
          <ul className="relative mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {e.highlights.map((f) => (
              <li key={f.title} className="rounded-xl border border-chalk/15 px-4 py-3">
                <p className="text-[15px]">{f.title}</p>
                {f.detail && <p className="mt-1 text-sm text-chalk/60">{f.detail}</p>}
              </li>
            ))}
          </ul>
        )}

        <div className="relative mt-auto pt-8">
          <div className="flex flex-col gap-6 rounded-xl bg-chalk/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-chalk/50">Starts in</p>
              <p className="mt-1 font-display text-[26px] font-semibold leading-none">{countdown.label}</p>
            </div>
            {open && (
              <Link
                to={`/register?run=${e.id}`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-chalk px-6 text-[15px] font-medium text-night transition-transform hover:-translate-y-0.5"
              >
                Register Now <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
          {/* Community links, all in a new tab: WhatsApp across the full width, Instagram and
              Strava side by side under it (stacked on phones), so no label wraps. */}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <a
              href={whatsappCommunityUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-chalk/30 px-4 text-[15px] font-medium text-chalk transition-colors hover:bg-chalk hover:text-night sm:col-span-2"
            >
              Join WhatsApp Community <span aria-hidden="true">↗</span>
            </a>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-chalk/30 px-4 text-[15px] font-medium text-chalk transition-colors hover:bg-chalk hover:text-night"
            >
              View Instagram <span aria-hidden="true">↗</span>
            </a>
            <a
              href={stravaUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-chalk/30 px-4 text-[15px] font-medium text-chalk transition-colors hover:bg-chalk hover:text-night"
            >
              Join 7AM Strava Group <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </div>
    </Reveal>
  )
}

export default function Home() {
  const runs = useUpcomingEvents()
  // The hero counts down to the soonest run; every open run is listed further down.
  const upcoming: Upcoming = runs === undefined ? undefined : (runs[0] ?? null)
  return (
    <>
      <Nav overHero />
      <main>
        <Hero upcoming={upcoming} anyOpen={!!runs?.some(isOpen)} />
        <Moments />
        {/* Builder credit mid-page: space above on Moments' white, flush against the grey Previous Events below. */}
        <section className="bg-page pt-10 md:pt-16">
          <SketchXFlowBand className="border-b" />
        </section>
        <PreviousEvents />
        <UpcomingEvents runs={runs} />
      </main>
      <Footer />
      <InviteBanner />
    </>
  )
}
