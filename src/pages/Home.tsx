import { useEffect, useState, type CSSProperties } from 'react'
import { InviteBanner } from '../components/InviteBanner'
import { Footer, Nav } from '../components/SiteChrome'
import { ButtonLink, Chip, PhotoVeil, Reveal, SectionHeader, cx } from '../components/ui'
import {
  batchLabel,
  formatDay,
  formatLongDate,
  instagramUrl,
  whatsappCommunityUrl,
  stayTunedCover,
  tagline,
  type EventSummary,
  type Photo,
} from '../data/site'
import { usePreviousEvents, useSitePhotos } from '../lib/content'
import { useUpcomingEvent } from '../lib/events'
import { useCountUp, useCountdown, useInView } from '../lib/hooks'

/** The admin's posted run: undefined while loading, null when nothing is posted. */
type Upcoming = EventSummary | null | undefined

const startsAt = (e: EventSummary) => new Date(`${e.date}T${e.startTime}:00`)
/** Open for registration: the admin's switch is on and there's room left. */
const isOpen = (e: EventSummary) => e.registrationOpen !== false && !(e.maxRunners !== null && e.registered >= e.maxRunners)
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
          {/* Phones are tall and these photos are wide: show the whole photo over a
              blurred copy of itself instead of cropping to the middle person. */}
          <img src={p.src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-90 md:hidden" />
          <img
            src={p.src}
            alt={p.alt}
            className={cx(
              // Phones: whole photo near the top, so the title can sit below it.
              'absolute inset-0 h-full w-full object-contain object-[center_14%] md:object-cover md:[object-position:var(--pos)] md:[transform-origin:var(--pos)]',
              i === active && 'animate-kenburns',
            )}
          />
        </div>
      ))}
    </div>
  )
}

function Hero({ upcoming }: { upcoming: Upcoming }) {
  const heroPhotos = useSitePhotos('hero') // edited in Admin → Media
  return (
    // Phones: text at the bottom, under the photo. Wider screens: centred over it.
    <section className="relative flex min-h-[max(100svh,640px)] items-end justify-center overflow-hidden bg-band pb-24 pt-32 md:min-h-[max(100svh,760px)] md:items-center md:py-32">
      <CrossfadePhotos photos={heroPhotos} />
      {/* Even 20% white veil over the whole photo (no centre glow), so faces stay clear. */}
      <PhotoVeil />
      {/* White text over the photos; the soft shadow keeps it readable on light walls and sky. */}
      <div className="relative flex flex-col items-center px-6 text-center text-white [text-shadow:0_2px_16px_rgba(0,0,0,0.55),0_1px_3px_rgba(0,0,0,0.35)]">
        <h1 className="font-script font-normal leading-[0.78]">
          <span className="sr-only">7AM Run Club</span>
          <span aria-hidden="true" className="block -rotate-[8deg] animate-write text-[4.25rem] md:text-[clamp(6rem,12vw,9.5rem)]">
            7AM
          </span>
          <span
            aria-hidden="true"
            className="block -translate-y-2 translate-x-[12%] -rotate-[8deg] animate-write text-[3.75rem] [animation-delay:1.1s] md:text-[clamp(5rem,10vw,8rem)]"
          >
            Run Club
          </span>
        </h1>
        <p className="mt-6 animate-rise text-lg font-medium [animation-delay:1.6s] md:mt-10 md:text-xl">{tagline}</p>
        {upcoming && <NextRunCountdown event={upcoming} />}
        <div className="mt-8 animate-rise [animation-delay:1.8s] [text-shadow:none]">
          <ButtonLink to="#upcoming" variant="pill">
            {upcoming && isOpen(upcoming) ? 'Register for the next run' : 'Next run details'}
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

function RoundButton({ dir, onClick }: { dir: 'prev' | 'next'; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 'prev' ? 'Previous moment' : 'Next moment'}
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
    <section id="moments" className="bg-page py-16 md:py-28">
      <div className="container-site">
        <SectionHeader
          eyebrow="01 · Moments"
          title="Caught mid-stride"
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
              <span className="text-[#696969]">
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
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-band">
          <img
            src={event.cover}
            alt={event.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <PhotoVeil />
        </div>
        <span className="pointer-events-none absolute -bottom-7 right-4 font-display text-[96px] font-semibold leading-none text-numeral md:-bottom-9 md:text-[120px]">
          {batchLabel(event.batch)}
        </span>
      </div>
      <p className="mt-6 text-xs font-normal uppercase tracking-[0.2em] text-faint">
        Event {batchLabel(event.batch)} · {formatLongDate(event.date)}
      </p>
      <h3 className="mt-2 text-2xl font-normal">{event.title}</h3>
      <div className="mt-3 flex items-center gap-2">
        {event.distances.map((d) => (
          <Chip key={d}>{d} KM</Chip>
        ))}
        <span className="ml-1 text-sm text-faint">
          <span className="font-display font-semibold text-ink">{runners}</span> runners
        </span>
      </div>
    </Reveal>
  )
}

function PreviousEvents() {
  const previousEvents = usePreviousEvents() // edited in Admin → Media
  if (previousEvents.length === 0) return null
  return (
    <section className="bg-band py-16 md:py-28">
      <div className="container-site">
        <SectionHeader eyebrow="02 · Archive" title="Previous Events" />
        <div className="grid grid-cols-1 gap-12 sm:grid-cols-2 sm:gap-6 md:grid-cols-3">
          {previousEvents.map((e, i) => (
            <PreviousEventCard key={`${e.batch}-${e.title}`} event={e} index={i} />
          ))}
        </div>
      </div>
    </section>
  )
}

function StartsIn({ event }: { event: EventSummary }) {
  const countdown = useCountdown(startsAt(event))
  return <p className="text-xs uppercase tracking-[0.12em] text-faint">Starts in {countdown.label}</p>
}

/** Same card, same type pattern, shown while the admin hasn't posted the next run. */
function StayTunedCard() {
  return (
    <section id="upcoming" className="bg-page py-16 md:py-28">
      <div className="container-site">
        <SectionHeader eyebrow="03 · Upcoming Event" title="Next Run" />
        <Reveal className="grid grid-cols-12 overflow-hidden rounded-2xl border border-line bg-page shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
          <div className="relative col-span-12 bg-band md:col-span-5">
            <img src={stayTunedCover} alt="The 7AM Run Club crew" className="h-full min-h-[240px] w-full object-cover md:min-h-[440px]" />
            <PhotoVeil />
          </div>
          <div className="col-span-12 flex flex-col p-6 md:col-span-7 md:p-10">
            <p className="font-display text-[28px] font-semibold leading-tight">Stay Tuned for Next Run Details</p>
            <p className="mt-2 text-[15px] text-muted">The next run will be announced here soon. Every run starts at 7.</p>
            <div className="mt-8 flex flex-col gap-1 rounded-lg bg-band px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-display text-[15px] font-semibold">Registrations open when the run is posted</p>
              <p className="text-xs uppercase tracking-[0.12em] text-faint">Coming soon</p>
            </div>
            <div className="mt-auto flex flex-wrap gap-3 pt-8">
              <ButtonLink to={instagramUrl} arrow>
                Follow on Instagram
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

function UpcomingEvent({ upcoming }: { upcoming: Upcoming }) {
  // While loading, hold the card's space empty so neither version flashes in first.
  if (upcoming === undefined) {
    return (
      <section id="upcoming" aria-busy="true" className="bg-page py-16 md:py-28">
        <div className="container-site">
          <SectionHeader eyebrow="03 · Upcoming Event" title="Next Run" />
          <div className="min-h-[440px] animate-pulse rounded-2xl border border-line bg-band" />
        </div>
      </section>
    )
  }
  if (!upcoming) return <StayTunedCard />
  const e = upcoming
  const spotsLeft = e.maxRunners ? Math.max(0, e.maxRunners - e.registered) : null
  const full = spotsLeft === 0
  const open = isOpen(e)
  return (
    <section id="upcoming" className="bg-page py-16 md:py-28">
      <div className="container-site">
        <SectionHeader eyebrow="03 · Upcoming Event" title={`${e.title} — Batch ${batchLabel(e.batch)}`} />
        <Reveal className="grid grid-cols-12 overflow-hidden rounded-2xl border border-line bg-page shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
          <div className="relative col-span-12 bg-band md:col-span-5">
            <img src={e.cover} alt={`${e.title} route`} className="h-full min-h-[240px] w-full object-cover md:min-h-[440px]" />
            <PhotoVeil />
          </div>
          <div className="col-span-12 flex flex-col p-6 md:col-span-7 md:p-10">
            <p className="font-display text-[28px] font-semibold leading-tight">{formatDay(e.date)}</p>
            <p className="mt-2 text-[15px] text-muted">
              {formatTime(e.startTime)} · Meet at {e.meetingPoint}
            </p>
            <div className="mt-4 flex items-center gap-2">
              {e.distances.map((d) => (
                <Chip key={d}>{d} KM</Chip>
              ))}
              <span className="ml-1 font-display text-[15px] font-semibold">{e.feeInr === 0 ? 'Free' : `₹${e.feeInr}`}</span>
            </div>
            {/* Highlights appear only if the admin added them to this run. */}
            {!!e.highlights?.length && (
              <dl className="mt-8 grid grid-cols-1 gap-4 border-t border-line pt-6 sm:grid-cols-3 sm:gap-6">
                {e.highlights.map((f) => (
                  <div key={f.title}>
                    <dt className="text-[15px] font-normal">{f.title}</dt>
                    <dd className="mt-1 text-sm text-faint">{f.detail}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-8 flex flex-col gap-1 rounded-lg bg-band px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-display text-[15px] font-semibold">
                {open
                  ? `${e.registered} registered${spotsLeft !== null ? ` · ${spotsLeft} spots left` : ''}`
                  : full
                    ? `Run full · ${e.registered} registered`
                    : 'Registrations closed'}
              </p>
              <StartsIn event={e} />
            </div>
            <div className="mt-auto flex flex-wrap gap-3 pt-8">
              {open ? (
                <ButtonLink to="/register" arrow>
                  Register Now
                </ButtonLink>
              ) : (
                <ButtonLink to={whatsappCommunityUrl} arrow>
                  Join WhatsApp Community
                </ButtonLink>
              )}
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

export default function Home() {
  const upcoming = useUpcomingEvent()
  return (
    <>
      <Nav overHero />
      <main>
        <Hero upcoming={upcoming} />
        <Moments />
        <PreviousEvents />
        <UpcomingEvent upcoming={upcoming} />
      </main>
      <Footer />
      <InviteBanner />
    </>
  )
}
