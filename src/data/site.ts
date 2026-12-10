// Seed content taken from the approved SketchXFlow design.
// Stands in for the Supabase tables until the backend is wired up.

const img = (file: string) => `/images/${file}`

export type Distance = 3 | 5 | 10 | 15
/** Every distance a run can offer, longest first (the order they're listed everywhere). 10 and 15 KM
 *  are for long-run days (migration 20261211090000). */
export const DISTANCES: Distance[] = [15, 10, 5, 3]
/** A run's distances in that order, whatever order they were saved in. */
export const inOrder = (ds: readonly number[]) => DISTANCES.filter((d) => ds.includes(d))

/** What a runner signs up for: one of the run's distances, or its warm-up (its km set by the admin). */
export type Choice = Distance | 'warmup'

export const WARMUP_MIN_KM = 1
export const WARMUP_MAX_KM = 10 // matches the check in migration 20261209120000

/** "5 KM", or "2 KM Warm-up" for a warm-up registration. */
export const kmLabel = (km: number, warmup = false) => `${km} KM${warmup ? ' Warm-up' : ''}`

/** Everything a run offers, longest first: "10 KM · 5 KM · 3 KM · 2 KM Warm-up". */
export const distancesLabel = (e: Pick<EventSummary, 'distances' | 'warmupKm'>) =>
  [...inOrder(e.distances).map((d) => kmLabel(d)), ...(e.warmupKm ? [kmLabel(e.warmupKm, true)] : [])].join(' · ')

export interface EventSummary {
  /** Database id; only on runs loaded from Supabase (the sample runs below have none). */
  id?: string
  batch: number
  title: string
  date: string // ISO date
  startTime: string // "07:00"
  meetingPoint: string
  /** The admin's "Map link" for the meeting point (any Google Maps / share link). */
  mapUrl?: string | null
  distances: Distance[]
  /** The warm-up run's km, when the admin added one (a third choice next to 5 KM / 3 KM). */
  warmupKm?: number | null
  feeInr: number
  cover: string
  /** More images the admin added after the cover; Home and Registration show them as a carousel. */
  gallery?: string[]
  registered: number
  maxRunners: number | null
  /** The admin's "Registrations open" switch; missing on the sample runs (treated as open). */
  registrationOpen?: boolean
  /** A capped run with no spots left. Visitors only get this yes/no, never the count. */
  full?: boolean
  /** The payment QR the admin uploaded for this run, and the UPI ID they entered. */
  qrUrl?: string | null
  upiId?: string | null
  /** The admin's announcement ("Run details"), shown as typed at the top of Registration. */
  details?: string
  runners?: number
  /** Up to three highlights the admin adds when posting the run (shown only if present). */
  highlights?: Highlight[]
}

/** Where "View on Maps" goes: the admin's map link, else a Google Maps search for the meeting point. */
export const mapLink = (e: Pick<EventSummary, 'mapUrl' | 'meetingPoint'>) =>
  e.mapUrl?.trim() || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.meetingPoint)}`

export interface Highlight {
  title: string
  detail: string
}

export interface Photo {
  src: string
  caption: string
  alt: string
  /** CSS object-position for cropped tiles, e.g. 'center top' to keep a face in a portrait shot. */
  position?: string
  /** 'contain' shows the whole photo over a blurred copy of itself (for tall photos in wide carousels). */
  fit?: 'cover' | 'contain'
}

// Two halves so the Home hero can put the second on its own line on phones.
export const taglineParts = ['Run. Meet. Connect.', 'Your pace. Your people.'] as const
export const tagline = taglineParts.join(' ')

export const instagramUrl = 'https://www.instagram.com/7amrunclub/'
export const whatsappCommunityUrl = 'https://chat.whatsapp.com/IP9wcxCUyevGJFgL2FpcY4'
export const stravaUrl = 'https://strava.app.link/SpIwz6boF8b'

export const heroPhotos: Photo[] = [
  // Faces sit just below the middle; trim the bare wall above them on wide screens.
  { src: img('hero-ice-cream-crew.jpg'), caption: '', alt: 'Three club members laughing over ice cream after a run', position: 'center 70%' },
  // The group fills the lower half under tall trees; keep everyone in, trim the treetops.
  {
    src: img('hero-beach-group.jpg'),
    caption: '',
    alt: 'A big 7AM Run Club group on the sand under casuarina trees, around the club flag',
    position: 'center 75%',
  },
]

export const homeCarousel: Photo[] = [
  {
    src: img('club-crew-group.jpg'),
    caption: 'Run Rally Connect',
    alt: 'The 7AM Run Club group at Run Rally Connect on the pickleball court, holding the club flag',
  },
  {
    src: img('carousel-park-meetup.jpg'),
    caption: 'Ice Cream Run',
    alt: 'A big 7AM Run Club group at the Ice Cream Run, holding the club flag',
    position: 'center 60%',
  },
  {
    src: img('carousel-sunny-group.jpg'),
    caption: 'The Lake Run',
    alt: 'The 7AM Run Club group at The Lake Run, pointing at the club flag',
  },
]

export const nextEvent: EventSummary = {
  batch: 4,
  title: 'Harbour Sunrise Run',
  date: '2026-12-14',
  startTime: '07:00',
  meetingPoint: 'Gate 2, City Stadium',
  distances: [5, 3],
  feeInr: 299,
  cover: img('carousel-park-meetup.jpg'),
  registered: 42,
  maxRunners: 60,
  highlights: [
    { title: 'Sharp 7:00 AM', detail: 'Warm-up starts 6:45 AM' },
    { title: 'Harbour Loop', detail: 'Flat, paced, hydration' },
    { title: 'Verified Entry', detail: 'UPI proof & instant check' },
  ],
}

/** Photo used in the Upcoming Event card while no run is posted (and for a run without a cover). */
export const stayTunedCover = img('club-crew-group.jpg')

export const previousEvents: EventSummary[] = [
  {
    batch: 3,
    // Most recent run. Distances are still placeholders.
    title: 'Run Rally Connect',
    date: '2026-11-29',
    startTime: '07:00',
    meetingPoint: 'Lake Gate',
    distances: [5, 3],
    feeInr: 299,
    cover: img('event-2026-11-29.jpg'),
    registered: 60,
    maxRunners: null,
    runners: 60,
  },
  {
    batch: 2,
    // Date and distance are still placeholders.
    title: 'Ice Cream Run',
    date: '2026-10-19',
    startTime: '07:00',
    meetingPoint: 'Beach Road',
    distances: [5],
    feeInr: 249,
    cover: img('carousel-park-meetup.jpg'),
    registered: 50,
    maxRunners: null,
    runners: 50,
  },
  {
    batch: 1,
    title: 'First Run',
    date: '2026-07-12',
    startTime: '07:00',
    meetingPoint: 'Promenade',
    distances: [3],
    feeInr: 199,
    cover: img('gallery-first-run.jpg'),
    registered: 12,
    maxRunners: null,
    runners: 12,
  },
]

export const loginPhotos: Photo[] = [
  { src: img('auth-seawalk-jump.jpg'), caption: 'Seawalk Run', alt: '', position: 'center 55%' },
  // The group stretches in the lower half, so keep the bottom in view.
  { src: img('auth-promenade-stretch.jpg'), caption: 'Morning stretch', alt: '', position: 'center 80%' },
  { src: img('auth-track-stretch.jpg'), caption: 'Stadium stretch', alt: '', position: 'center 60%' },
]

export const formatDay = (iso: string) =>
  new Date(`${iso}T00:00:00`)
    .toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })
    .replace(',', '')
    .toUpperCase()

export const formatLongDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

// ---------------------------------------------------------------------------
// Remaining pages. Only the club's own photos are used; no stock or AI images.

export const payment = { upiId: '7amrunclub@upi', payee: '7AM Run Club' }

export const registrationCover = img('club-crew-group.jpg')

export const galleryCarousel: Photo[] = [
  // The carousel is a 21:9 strip: wide shots fill it, tall ones use fit: 'contain'.
  {
    src: img('gallery-kudla-run.jpg'),
    caption: 'Kudla Run · World Heart Day',
    alt: 'The 7AM Run Club team in race bibs on stage at Kudla Run, holding the club flag',
    position: 'center 80%',
  },
  {
    src: img('carousel-park-meetup.jpg'),
    caption: 'Ice Cream Run',
    alt: 'A big 7AM Run Club group at the Ice Cream Run, holding the club flag',
    position: 'center 62%',
  },
  {
    src: img('carousel-sunny-group.jpg'),
    caption: 'The Lake Run',
    alt: 'The 7AM Run Club group at The Lake Run, pointing at the club flag',
    position: 'center 65%',
  },
  {
    src: img('club-crew-group.jpg'),
    caption: 'Run Rally Connect',
    alt: 'The 7AM Run Club group at Run Rally Connect on the pickleball court, holding the club flag',
    position: 'center 55%',
  },
]

export const galleryPhotos: Photo[] = [
  // Keep first.
  {
    src: img('court-flatlay-pickleball.jpg'),
    caption: 'Pickleball morning',
    alt: 'A club member lying on the court with two pickleball paddles and balls, seen from above',
    position: 'center top',
  },
  {
    src: img('gallery-memento-haleyangadi.jpg'),
    caption: 'Memento · Haleyangadi Seawalk Run 2026',
    alt: 'Club members pointing at the memento presented to 7AM Run Club at the Haleyangadi Seawalk Run',
    // Tall photo in a 4:3 tile: frame the group and the trophy, trimming the banner top.
    position: 'center 68%',
  },
  {
    src: img('hero-ice-cream-crew.jpg'),
    caption: 'Ice cream after the run',
    alt: 'Three club members laughing over ice cream cones',
  },
  {
    src: img('gallery-park-run.jpg'),
    caption: 'Park run',
    alt: 'Runners in full stride along a tree-lined park path',
  },
  {
    src: img('gallery-pre-run-huddle.jpg'),
    caption: 'Pre-run huddle',
    alt: 'Club members gathering on the lakeside path before the run',
  },
  {
    src: img('gallery-climbing-frame.jpg'),
    caption: 'Park playground fun',
    alt: 'Runners posing on a green climbing frame in the park',
    position: 'center 40%',
  },
  {
    src: img('gallery-crew-with-flag.jpg'),
    caption: 'Park Run',
    alt: 'Eight runners holding the 7AM Run Club flag',
    position: 'center 72%',
  },
  {
    src: img('gallery-beach-run.jpg'),
    caption: 'Beach run',
    alt: 'Two runners jogging barefoot along the shoreline',
    position: 'center 40%',
  },
  {
    src: img('gallery-warm-up-stretch.jpg'),
    caption: 'Warm-up stretch',
    alt: 'A row of runners stretching on the paving under the trees before the run',
  },
  {
    src: img('gallery-post-run-catch-up.jpg'),
    caption: 'Post-run catch-up',
    alt: 'Two runners resting on a low wall after the run',
    position: 'center 82%',
  },
  {
    src: img('gallery-morning-stretch.jpg'),
    caption: 'Morning stretch',
    alt: 'Runners stretching with arms raised on a tree-lined street',
    position: 'center 55%',
  },
  {
    src: img('gallery-run-day.jpg'),
    caption: 'Hunt Run Winner',
    alt: 'Club members with the Hunt Run winner holding a prize cheque',
    position: 'center 45%',
  },
  { src: img('gallery-coffee-at-katte.jpg'), caption: 'Coffee at Katte', alt: 'Runners taking a group selfie outside Katte café' },
  { src: img('gallery-beach-warm-up.jpg'), caption: 'Beach warm-up', alt: 'Runners warming up with a ball on the sand among the trees' },
  { src: img('gallery-beach-gathering.jpg'), caption: 'Beach gathering', alt: 'Club members gathering on the beach path' },
  { src: img('gallery-seaside-stretch.jpg'), caption: 'Seaside stretch', alt: 'A row of runners stretching by the sea' },
  { src: img('gallery-post-run-uno.jpg'), caption: 'Post-run UNO', alt: 'Club members playing UNO around a wooden table after the run' },
  { src: img('gallery-beach-crew.jpg'), caption: 'Beach crew', alt: 'Six club members pointing at the camera among the trees by the beach' },
  { src: img('gallery-seaside-squad.jpg'), caption: 'Seaside squad', alt: 'Four club members pointing at the camera on the sand' },
  {
    src: img('gallery-casuarina-grove.jpg'),
    caption: 'Casuarina grove',
    alt: 'Four club members posing on the sand under tall casuarina trees',
    // Tall photo in a 4:3 tile: keep the group, trim the treetops.
    position: 'center 84%',
  },
  // Keep last: where it all began.
  {
    src: img('gallery-first-run.jpg'),
    caption: 'Our first run',
    alt: 'The first 7AM Run Club group outside Coverse café, holding the club flag',
    position: 'center 70%',
  },
]

export const profileBanner = img('carousel-sunny-group.jpg')

export type Status = 'pending' | 'verified' | 'rejected'

/**
 * The club's own account. Every admin can do the same things (the database makes no
 * distinction); this only labels who the club belongs to in Admin → Runners, so the
 * other admins read as sub-admins helping out.
 */
export const mainAdminEmail = 'shreeshatech08@gmail.com'


export const formatPhone = (d: string) => (d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : d)

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
