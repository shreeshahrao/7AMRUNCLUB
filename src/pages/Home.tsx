import { useEffect, useState } from 'react'
import { Footer, Nav } from '../components/SiteChrome'
import { ButtonLink, Chip, Reveal, SectionHeader, cx } from '../components/ui'
import {
  batchLabel,
  formatDay,
  formatLongDate,
  heroPhotos,
  homeCarousel,
  instagramUrl,
  stayTunedCover,
  upcomingEvent,
  previousEvents,
  tagline,
  type EventSummary,
  type Photo,
} from '../data/site'
import { useCountUp, useCountdown, useInView } from '../lib/hooks'

// In development, add ?noEvent to the URL to preview Home with no run posted.
const upcoming: EventSummary | null =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('noEvent') ? null : upcomingEvent
const startsAt = (e: EventSummary) => new Date(`${e.date}T${e.startTime}:00`)

function NextRunCountdown({ event }: { event: EventSummary }) {
  const countdown = useCountdown(startsAt(event))
  if (countdown.done) return null
  return (
    <p className="mt-4 flex animate-rise items-center gap-3 [animation-delay:1.7s]">
      <span className="text-[13px] font-normal uppercase tracking-[0.2em] text-[#696969]">Next run</span>
      <span className="text-[#696969]">·</span>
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
  const [active] = useAutoplay(photos.length, 6000, false)
  return (
    <div className={cx('absolute inset-0 overflow-hidden', className)}>
      {photos.map((p, i) => (
        <img
          key={p.src}
          src={p.src}
          alt={p.alt}
          className={cx(
            'absolute inset-0 h-full w-full object-cover transition-opacity duration-[1200ms]',
            i === active ? 'animate-kenburns opacity-100' : 'opacity-0',
          )}
        />
      ))}
    </div>
  )
}

function Hero() {
  return (
    <section className="relative flex min-h-[max(100svh,760px)] items-center justify-center overflow-hidden bg-band py-32">
      <CrossfadePhotos photos={heroPhotos} />
      {/* Soft white veil keeps ink text readable on any photo. */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: 'radial-gradient(ellipse 46% 52% at 50% 52%, rgba(255,255,255,.72), rgba(255,255,255,0) 100%)' }}
      />
      <div className="relative flex flex-col items-center text-center">
        <img src="/brand/logo-badge.svg" width={96} height={96} alt="7AM Run Club" className="animate-rise" />
        <p className="mt-5 animate-rise text-base font-normal [animation-delay:80ms]">
          7AM Run Club{upcoming && ` — ${upcoming.title}`}
        </p>
        <h1 className="mt-2 font-script font-normal leading-[0.78] text-script">
          <span className="sr-only">7AM Run Club</span>
          <span aria-hidden="true" className="block -rotate-[8deg] animate-write text-[clamp(6rem,12vw,9.5rem)]">
            7AM
          </span>
          <span
            aria-hidden="true"
            className="block -translate-y-2 translate-x-[12%] -rotate-[8deg] animate-write text-[clamp(5rem,10vw,8rem)] [animation-delay:1.1s]"
          >
            Run Club
          </span>
        </h1>
        <p className="mt-10 animate-rise text-xl font-normal [animation-delay:1.6s]">{tagline}</p>
        {upcoming && <NextRunCountdown event={upcoming} />}
        <div className="mt-8 animate-rise [animation-delay:1.8s]">
          <ButtonLink to="#upcoming" variant="pill">
            {upcoming ? 'Register for the next run' : 'Next run details'}
          </ButtonLink>
        </div>
      </div>
      <a
        href="#moments"
        className="absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#696969] transition-colors hover:text-ink"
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
  const [paused, setPaused] = useState(false)
  const [active, setActive] = useAutoplay(homeCarousel.length, 5000, paused)
  const n = homeCarousel.length
  const next = (active + 1) % n
  const pad = (v: number) => String(v).padStart(2, '0')
  return (
    <section id="moments" className="bg-page py-28">
      <div className="container-site">
        <SectionHeader
          eyebrow="01 · Moments"
          title="Morning light on the road"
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
            className="col-span-8"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <div className="relative aspect-video overflow-hidden rounded-xl bg-band">
              {homeCarousel.map((p, i) => (
                <img
                  key={p.src}
                  src={p.src}
                  alt={p.alt}
                  style={{ objectPosition: p.position }}
                  className={cx(
                    'absolute inset-0 h-full w-full object-cover transition-opacity duration-700',
                    i === active ? 'animate-kenburns opacity-100' : 'opacity-0',
                  )}
                />
              ))}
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
                  key={p.src}
                  className={cx('h-1.5 rounded-full transition-all duration-300', i === active ? 'w-6 bg-ink' : 'w-1.5 bg-line')}
                />
              ))}
            </div>
          </figure>
          <button
            type="button"
            onClick={() => setActive(next)}
            aria-label={`Next: ${homeCarousel[next].caption}`}
            className="col-span-4 mt-6 text-left opacity-60 transition-opacity hover:opacity-90"
          >
            <div className="aspect-[4/3] overflow-hidden rounded-xl bg-band">
              <img src={homeCarousel[next].src} alt="" className="h-full w-full object-cover" />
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
        <div className="aspect-[4/3] overflow-hidden rounded-xl bg-band">
          <img
            src={event.cover}
            alt={event.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>
        <span className="pointer-events-none absolute -bottom-9 right-4 font-display text-[120px] font-semibold leading-none text-numeral">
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
  return (
    <section className="bg-band py-28">
      <div className="container-site">
        <SectionHeader eyebrow="02 · Archive" title="Previous Events" />
        <div className="grid grid-cols-3 gap-6">
          {previousEvents.map((e, i) => (
            <PreviousEventCard key={e.batch} event={e} index={i} />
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
    <section id="upcoming" className="bg-page py-28">
      <div className="container-site">
        <SectionHeader eyebrow="03 · Upcoming Event" title="Next Run" />
        <Reveal className="grid grid-cols-12 overflow-hidden rounded-2xl border border-line bg-page shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
          <div className="col-span-5 bg-band">
            <img src={stayTunedCover} alt="The 7AM Run Club crew" className="h-full min-h-[440px] w-full object-cover" />
          </div>
          <div className="col-span-7 flex flex-col p-10">
            <p className="font-display text-[28px] font-semibold leading-tight">Stay Tuned for Next Run Details</p>
            <p className="mt-2 text-[15px] text-muted">The next run will be announced here soon. Every run starts at 7.</p>
            <div className="mt-8 flex items-center justify-between rounded-lg bg-band px-5 py-4">
              <p className="font-display text-[15px] font-semibold">Registrations open when the run is posted</p>
              <p className="text-xs uppercase tracking-[0.12em] text-faint">Coming soon</p>
            </div>
            <div className="mt-auto flex gap-3 pt-8">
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

function UpcomingEvent() {
  if (!upcoming) return <StayTunedCard />
  const e = upcoming
  const spotsLeft = e.maxRunners ? e.maxRunners - e.registered : null
  return (
    <section id="upcoming" className="bg-page py-28">
      <div className="container-site">
        <SectionHeader eyebrow="03 · Upcoming Event" title={`${e.title} — Batch ${batchLabel(e.batch)}`} />
        <Reveal className="grid grid-cols-12 overflow-hidden rounded-2xl border border-line bg-page shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
          <div className="col-span-5 bg-band">
            <img src={e.cover} alt={`${e.title} route`} className="h-full min-h-[440px] w-full object-cover" />
          </div>
          <div className="col-span-7 flex flex-col p-10">
            <p className="font-display text-[28px] font-semibold leading-tight">{formatDay(e.date)}</p>
            <p className="mt-2 text-[15px] text-muted">
              {e.startTime === '07:00' ? '7:00 AM' : e.startTime} · Meet at {e.meetingPoint}
            </p>
            <div className="mt-4 flex items-center gap-2">
              {e.distances.map((d) => (
                <Chip key={d}>{d} KM</Chip>
              ))}
              <span className="ml-1 font-display text-[15px] font-semibold">₹{e.feeInr}</span>
            </div>
            {/* Highlights appear only if the admin added them to this run. */}
            {!!e.highlights?.length && (
              <dl className="mt-8 grid grid-cols-3 gap-6 border-t border-line pt-6">
                {e.highlights.map((f) => (
                  <div key={f.title}>
                    <dt className="text-[15px] font-normal">{f.title}</dt>
                    <dd className="mt-1 text-sm text-faint">{f.detail}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-8 flex items-center justify-between rounded-lg bg-band px-5 py-4">
              <p className="font-display text-[15px] font-semibold">
                {e.registered} registered{spotsLeft !== null && ` · ${spotsLeft} spots left`}
              </p>
              <StartsIn event={e} />
            </div>
            <div className="mt-auto flex gap-3 pt-8">
              <ButtonLink to="/register" arrow>
                Register Now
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

export default function Home() {
  return (
    <>
      <Nav overHero />
      <main>
        <Hero />
        <Moments />
        <PreviousEvents />
        <UpcomingEvent />
      </main>
      <Footer />
    </>
  )
}
