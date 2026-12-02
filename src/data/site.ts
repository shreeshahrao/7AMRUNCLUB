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
}

export const tagline = 'Early miles. Good people. Every run starts at 7.'

export const instagramUrl = 'https://www.instagram.com/7amrunclub/'

export const heroPhotos: Photo[] = [
  { src: img('07544960aa11cf645f00bd89.png'), caption: '', alt: '' },
  { src: img('07f72997d58018938e531b8d.jpg'), caption: '', alt: '' },
]

export const homeCarousel: Photo[] = [
  {
    src: img('club-crew-group.jpg'),
    caption: 'The 7AM Run Club crew',
    alt: 'The 7AM Run Club group photo on the court, holding the club sign',
  },
  {
    src: img('carousel-park-meetup.jpg'),
    caption: 'Park meet-up',
    alt: 'A big 7AM Run Club group in the park, holding the club flag',
    position: 'center 60%',
  },
  {
    src: img('efca49540dd0a2502c001718.jpg'),
    caption: 'Harbour Promenade',
    alt: 'Runners moving along the harbour promenade at sunrise',
  },
  {
    src: img('2d37d0507222990d4f3c1c9c.jpg'),
    caption: 'Dawn gathering · City Stadium',
    alt: 'Runners gathering at dawn near the harbour',
  },
  {
    src: img('99f3957ecbcd08f1c4a8c44c.png'),
    caption: 'Pace group · Harbour road',
    alt: 'Runners pacing together along the harbour road',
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
  cover: img('66a784c187cf92d0e09e018a.jpg'),
  registered: 42,
  maxRunners: 60,
  highlights: [
    { title: 'Sharp 7:00 AM', detail: 'Warm-up starts 6:45 AM' },
    { title: 'Harbour Loop', detail: 'Flat, paced, hydration' },
    { title: 'Verified Entry', detail: 'UPI proof & instant check' },
  ],
}

/**
 * The run shown in Home's "Upcoming Event" card, or null when the admin hasn't
 * published one yet (the card then says "Stay Tuned for Next Run Details").
 */
export const upcomingEvent: EventSummary | null = nextEvent

/** Photo used in the Upcoming Event card while no run is posted. */
export const stayTunedCover = img('club-crew-group.jpg')

export const previousEvents: EventSummary[] = [
  {
    batch: 3,
    title: 'Sunrise Lake Loop',
    date: '2026-11-16',
    startTime: '07:00',
    meetingPoint: 'Lake Gate',
    distances: [5, 3],
    feeInr: 299,
    cover: img('bfc89e17a3bc00e182ea01c03aa0761e96322162.png'),
    registered: 64,
    maxRunners: null,
    runners: 64,
  },
  {
    batch: 2,
    title: 'Beach Road 5K',
    date: '2026-10-19',
    startTime: '07:00',
    meetingPoint: 'Beach Road',
    distances: [5],
    feeInr: 249,
    cover: img('5026c63e9e9c76282f7e441d.jpg'),
    registered: 48,
    maxRunners: null,
    runners: 48,
  },
  {
    batch: 1,
    title: 'First Light Run',
    date: '2026-09-21',
    startTime: '07:00',
    meetingPoint: 'Promenade',
    distances: [3],
    feeInr: 199,
    cover: img('acc59d70033b7466531fa9cf.jpg'),
    registered: 31,
    maxRunners: null,
    runners: 31,
  },
]

export const loginPhotos: Photo[] = [
  // People stand in the lower half, so keep the bottom (feet + pavement) in view.
  { src: img('login-crew-wall.jpg'), caption: 'The 7AM Run Club crew', alt: '', position: 'center bottom' },
  { src: img('de17cd72b874f1261cc0f927.jpg'), caption: '', alt: '' },
]

export const signupPhotos: Photo[] = [
  { src: img('fcfab85619b00471afed42ff.jpg'), caption: '', alt: '' },
  { src: img('de17cd72b874f1261cc0f927.jpg'), caption: '', alt: '' },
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
// Remaining pages. Swap any `img('...')` for the club's own photos in /public/images.

export const payment = { upiId: '7amrunclub@upi', payee: '7AM Run Club' }

export const registrationCover = img('2d37d0507222990d4f3c1c9c.jpg')

export const galleryCarousel: Photo[] = [
  { src: img('67d8fb94994b4dc2c73491c4bea79b8e4cdb2a64.png'), caption: 'Sunrise Lake Loop · 16 Nov', alt: 'Runners finishing the Sunrise Lake Loop' },
  { src: img('1dc04055d3b51c37bcea23d8.jpg'), caption: 'Beach Road 5K · 19 Oct', alt: 'Group stride along Beach Road' },
  { src: img('d45bf2273f071c7db2bb00dc.jpg'), caption: 'First Light Run · 21 Sep', alt: 'First Light Run warm-up circle' },
  { src: img('99f3957ecbcd08f1c4a8c44c.png'), caption: 'Harbour road · Pace group', alt: 'Runners pacing together along the harbour road' },
]

export const galleryPhotos: Photo[] = [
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
  {
    src: img('court-flatlay-pickleball.jpg'),
    caption: 'Pickleball morning',
    alt: 'A club member lying on the court with two pickleball paddles and balls, seen from above',
    position: 'center top',
  },
  { src: img('ece564adb91292a629ad0d66.png'), caption: 'Harbour Sunrise · Batch 04', alt: 'Runners gathering along the harbour promenade' },
  { src: img('3c48ae4046f90978377bf4e5f6609d198d91e51e.png'), caption: 'City Stadium warm-up · Batch 04', alt: 'Runners stretching together near City Stadium' },
  { src: img('693f9ecb7a386f2bda5dd0e1.jpg'), caption: 'Sunrise Lake Loop · Batch 03', alt: 'Pace group running beside the misty lake' },
  { src: img('72800c8d348b952878dd33a5.jpg'), caption: 'Coastal turn · Batch 03', alt: 'Runners turning along the coastal road' },
  { src: img('fdb5432642e186eb2d41dd88.jpg'), caption: 'Finish line · Batch 02', alt: 'Runners smiling after completing the 3K' },
  { src: img('8ebb6bce007e281a37f9c635.jpg'), caption: 'Post-run coffee · Batch 02', alt: 'Runners chatting over morning coffee' },
  { src: img('efca49540dd0a2502c001718.jpg'), caption: 'Harbour Promenade · Batch 01', alt: 'Runners moving along the harbour promenade' },
  { src: img('5026c63e9e9c76282f7e441d.jpg'), caption: 'Beach Road · Batch 02', alt: 'Beach Road 5K morning run' },
  { src: img('acc59d70033b7466531fa9cf.jpg'), caption: 'First Light Run · Batch 01', alt: 'First Light Run inaugural 3K' },
]

export const profileBanner = img('5faee94d3f0b73391ec806dcdce71b6c4ce19e1c.png')

export type Status = 'pending' | 'verified' | 'rejected'

export const myRegistrations: { event: string; batch: number; date: string; km: Distance; status: Status }[] = [
  { event: 'Harbour Sunrise Run', batch: 4, date: '2026-12-14', km: 5, status: 'pending' },
  { event: 'Sunrise Lake Loop', batch: 3, date: '2026-11-16', km: 5, status: 'verified' },
  { event: 'Beach Road 5K', batch: 2, date: '2026-10-19', km: 5, status: 'verified' },
  { event: 'First Light Run', batch: 1, date: '2026-09-21', km: 3, status: 'verified' },
]

export interface AdminRegistration {
  id: number
  name: string
  age: number
  phone: string
  emergency: string
  km: Distance
  proof: string
  at: string
  status: Status
}

export const adminRegistrations: AdminRegistration[] = [
  { id: 1, name: 'Aarav Nair', age: 31, phone: '9876543210', emergency: '9123456789', km: 5, proof: img('c4833082661e6c8d3579c74a.png'), at: '2026-12-02T21:14:00', status: 'pending' },
  { id: 2, name: 'Diya Menon', age: 27, phone: '9900122334', emergency: '9845011223', km: 3, proof: img('df040c55f5c6fb8a48c0d1b5.jpg'), at: '2026-12-02T20:02:00', status: 'verified' },
  { id: 3, name: 'Kabir Shetty', age: 41, phone: '9741155667', emergency: '9448077889', km: 5, proof: img('b0ef76a4ab132fb589162099.jpg'), at: '2026-12-01T06:40:00', status: 'verified' },
  { id: 4, name: 'Rohan Pai', age: 35, phone: '9886033441', emergency: '9035022110', km: 5, proof: img('a052e3eef519686d86dc4482.jpg'), at: '2026-12-01T05:58:00', status: 'pending' },
  { id: 5, name: 'Meera Kamath', age: 24, phone: '9945566778', emergency: '9632211009', km: 3, proof: img('df040c55f5c6fb8a48c0d1b5.jpg'), at: '2026-11-30T19:21:00', status: 'rejected' },
]

export const mediaLibrary: { id: number; src: string; caption: string; home: boolean; galleryCarousel: boolean; gallery: boolean }[] = [
  ...homeCarousel.map((p, i) => ({ id: i + 1, src: p.src, caption: p.caption, home: true, galleryCarousel: false, gallery: true })),
  ...galleryCarousel.map((p, i) => ({ id: i + 10, src: p.src, caption: p.caption, home: false, galleryCarousel: true, gallery: true })),
  { id: 20, src: img('715365195478d5564224fe18.jpg'), caption: 'Harbour pier crossing', home: false, galleryCarousel: false, gallery: true },
  { id: 21, src: img('f90a32718947fc0bedb7c2ea.jpg'), caption: 'Shoes before sunrise', home: false, galleryCarousel: false, gallery: true },
  { id: 22, src: img('e1627d2337572f4bae3165a9.jpg'), caption: 'Pinning the bib', home: false, galleryCarousel: false, gallery: true },
  { id: 23, src: img('7bb3efadf1edcd8a6859b1af.jpg'), caption: 'Route maps & espresso', home: false, galleryCarousel: false, gallery: false },
  { id: 24, src: img('e6a0d28cda3d9c4199ce7b52.png'), caption: 'Reviewing the morning shots', home: false, galleryCarousel: false, gallery: false },
]

export const formatPhone = (d: string) => (d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : d)

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
