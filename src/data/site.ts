// Seed content taken from the approved SketchXFlow design.
// Stands in for the Supabase tables until the backend is wired up.

const img = (file: string) => `/images/${file}`

export type Distance = 3 | 5

export interface EventSummary {
  batch: number
  title: string
  date: string // ISO date
  startTime: string // "07:00"
  meetingPoint: string
  distances: Distance[]
  feeInr: number
  cover: string
  registered: number
  maxRunners: number | null
  runners?: number
  /** Up to three highlights the admin adds when posting the run (shown only if present). */
  highlights?: Highlight[]
}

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

export const tagline = 'Early miles. Good people. Every run starts at 7.'

export const instagramUrl = 'https://www.instagram.com/7amrunclub/'

export const heroPhotos: Photo[] = [
  // Faces sit just below the middle; trim the bare wall above them on wide screens.
  { src: img('hero-ice-cream-crew.jpg'), caption: '', alt: 'Three club members laughing over ice cream after a run', position: 'center 70%' },
  // Faces are near the top of this 3:2 photo; keep them in view on wide screens.
  {
    src: img('carousel-kudla-trio.jpg'),
    caption: '',
    alt: 'Three club members with their Kudla Run medals, holding the 7AM Run Club flag',
    position: 'center top',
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
  // Runners stretch in the lower half under foggy trees, so keep the bottom in view.
  { src: img('auth-street-stretch.jpg'), caption: 'Morning stretch', alt: '', position: 'center bottom' },
  { src: img('gallery-crew-with-flag.jpg'), caption: 'Park Run', alt: '', position: 'center 70%' },
]

export const signupPhotos: Photo[] = [
  { src: img('gallery-morning-stretch.jpg'), caption: 'Morning stretch', alt: '', position: 'center 55%' },
  { src: img('auth-street-stretch.jpg'), caption: 'Morning stretch', alt: '', position: 'center bottom' },
]

export const clubStats = { runners: 320, runs: 24, km: 4180 }

export const batchLabel = (n: number) => String(n).padStart(2, '0')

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
    src: img('gallery-rainy-day-run.jpg'),
    caption: 'Rainy-day run',
    alt: 'Two runners on a wet road on an overcast morning',
    position: 'center 62%',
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
    caption: 'Run day',
    alt: 'Club members together after a run',
    position: 'center 45%',
  },
  { src: img('gallery-coffee-at-katte.jpg'), caption: 'Coffee at Katte', alt: 'Runners taking a group selfie outside Katte café' },
  { src: img('gallery-beach-warm-up.jpg'), caption: 'Beach warm-up', alt: 'Runners warming up with a ball on the sand among the trees' },
  { src: img('gallery-beach-gathering.jpg'), caption: 'Beach gathering', alt: 'Club members gathering on the beach path' },
  { src: img('gallery-seaside-stretch.jpg'), caption: 'Seaside stretch', alt: 'A row of runners stretching by the sea' },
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

export const myRegistrations: { event: string; batch: number; date: string; km: Distance; status: Status }[] = [
  { event: 'Harbour Sunrise Run', batch: 4, date: '2026-12-14', km: 5, status: 'pending' },
  { event: 'Run Rally Connect', batch: 3, date: '2026-11-29', km: 5, status: 'verified' },
  { event: 'Ice Cream Run', batch: 2, date: '2026-10-19', km: 5, status: 'verified' },
  { event: 'First Run', batch: 1, date: '2026-07-12', km: 3, status: 'verified' },
]

export interface AdminRegistration {
  id: number
  name: string
  age: number
  phone: string
  emergency: string
  km: Distance
  /** URL of the payment screenshot; '' when there isn't one (the sample rows below). */
  proof: string
  at: string
  status: Status
}

export const adminRegistrations: AdminRegistration[] = [
  { id: 1, name: 'Aarav Nair', age: 31, phone: '9876543210', emergency: '9123456789', km: 5, proof: '', at: '2026-12-02T21:14:00', status: 'pending' },
  { id: 2, name: 'Diya Menon', age: 27, phone: '9900122334', emergency: '9845011223', km: 3, proof: '', at: '2026-12-02T20:02:00', status: 'verified' },
  { id: 3, name: 'Kabir Shetty', age: 41, phone: '9741155667', emergency: '9448077889', km: 5, proof: '', at: '2026-12-01T06:40:00', status: 'verified' },
  { id: 4, name: 'Rohan Pai', age: 35, phone: '9886033441', emergency: '9035022110', km: 5, proof: '', at: '2026-12-01T05:58:00', status: 'pending' },
  { id: 5, name: 'Meera Kamath', age: 24, phone: '9945566778', emergency: '9632211009', km: 3, proof: '', at: '2026-11-30T19:21:00', status: 'rejected' },
]

export const mediaLibrary: { id: number; src: string; caption: string; home: boolean; galleryCarousel: boolean; gallery: boolean }[] = [
  ...homeCarousel.map((p, i) => ({ id: i + 1, src: p.src, caption: p.caption, home: true, galleryCarousel: false, gallery: true })),
  ...galleryCarousel.map((p, i) => ({ id: i + 10, src: p.src, caption: p.caption, home: false, galleryCarousel: true, gallery: true })),
  ...galleryPhotos.map((p, i) => ({ id: i + 20, src: p.src, caption: p.caption, home: false, galleryCarousel: false, gallery: true })),
]

export const formatPhone = (d: string) => (d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : d)

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
