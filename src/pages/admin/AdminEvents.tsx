import { createPortal } from 'react-dom'
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AttendanceScanner } from '../../components/AttendanceScanner'
import { InviteRunnersDialog } from '../../components/InviteRunnersDialog'
import { ShareRunDialog } from '../../components/ShareRunDialog'
import { CROPS, CropDialog, coverShapeOf, type CoverShape, type CropSpec } from '../../components/CropDialog'
import { NO_FILTER, RunnerFilterBar, firstRunLabel, matches, type FirstRun, type RunnerFilter } from '../../components/RunnerFilters'
import { genderLabel } from '../../lib/profile'
import { AdminNav, Footer } from '../../components/SiteChrome'
import { FormBanner, TextField } from '../../components/forms'
import { Button, PageHeaderBand, cx } from '../../components/ui'
import {
  DISTANCES,
  WARMUP_MAX_KM,
  WARMUP_MIN_KM,
  distancesLabel,
  inOrder,
  formatDateTime,
  formatLongDate,
  formatPhone,
  kmLabel,
  payment,
  type Distance,
  type Status,
} from '../../data/site'
import { publicMediaUrl, runIsOver } from '../../lib/events'
import { loadImageRatio, useImageRatio } from '../../lib/hooks'
import {
  createInvite,
  deleteEvent,
  fetchAdminEvents,
  fetchInvites,
  fetchRegistrants,
  canCheckIn,
  resetRegistration,
  revokeInvite,
  searchRunners,
  setAttendance,
  setRegistrationStatus,
  type AdminEventOption,
  type AdminRegistrant,
  type Invite,
  type RunnerOption,
} from '../../lib/registrations'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'
import { newId } from '../../lib/uuid'
import { StatusChip } from '../Profile'

const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
  // On phones, wide tables scroll sideways inside the card instead of widening the page.
  <div
    className={cx(
      'rounded-2xl bg-page p-5 md:p-10 max-md:[&_table]:block max-md:[&_table]:overflow-x-auto max-md:[&_table]:whitespace-nowrap',
      className,
    )}
  >
    {children}
  </div>
)

// What the public-media bucket accepts. SVG is turned into PNG first (QR codes often
// come as SVG); the bucket itself never takes SVG, which can carry scripts.
const EVENT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic']
const EVENT_IMAGE_MAX_BYTES = 15 * 1024 * 1024

/** Renders an SVG to a PNG (longest side 1200px) so it can be uploaded. */
async function svgToPng(file: File): Promise<File> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const w = img.naturalWidth || 1024
    const h = img.naturalHeight || 1024
    const scale = 1200 / Math.max(w, h)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff' // QR codes need a solid background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
    if (!blob) throw new Error('svg conversion failed')
    return new File([blob], file.name.replace(/\.svg$/i, '') + '.png', { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(url)
  }
}

function ImagePicker({
  label,
  value,
  onChange,
  onError,
  crop,
  square,
  mustCrop,
}: {
  label: string
  value: string | null
  /** `ratio` is the shape it was cropped to; left out when it went up uncropped. */
  onChange: (url: string, file: File, ratio?: number) => void
  onError: (message: string) => void
  crop: CropSpec
  square?: boolean
  /** Refuse an image the browser can't crop (HEIC outside Safari) instead of using it as it is. */
  mustCrop?: boolean
}) {
  // Picked and checked, waiting in the crop dialog.
  const [pending, setPending] = useState<File | null>(null)
  const ratio = useImageRatio(value)
  const accept = (f: File, aspect?: number) => {
    setPending(null)
    onChange(URL.createObjectURL(f), f, aspect)
  }
  return (
    <>
    {pending && (
      <CropDialog
        file={pending}
        spec={crop}
        title={label}
        onDone={(cropped, aspect) => (cropped ? accept(cropped, aspect) : setPending(null))}
        onUnreadable={() => {
          if (!mustCrop) return accept(pending) // e.g. a HEIC QR code: the bucket takes it, so upload it uncropped
          setPending(null)
          onError(`Couldn't open that image to crop it for the ${label.toLowerCase()}. Save it as JPG or PNG and try again.`)
        }}
      />
    )}
    <label className="block cursor-pointer">
      <span className="mb-2 block text-sm font-normal">{label}</span>
      {/* The preview takes the shape chosen in the crop dialog, as the site will show it. */}
      <span
        style={{ '--cover-ratio': ratio } as CSSProperties}
        className={cx(
          'flex items-center justify-center overflow-hidden rounded-lg border border-dashed border-faint bg-band text-sm text-faint transition-colors hover:border-ink',
          square ? 'h-40 w-40' : 'aspect-[var(--cover-ratio)] w-full',
        )}
      >
        {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : '↑ Upload image'}
      </span>
      <input
        type="file"
        accept={[...EVENT_IMAGE_TYPES, 'image/svg+xml'].join(',')}
        className="sr-only"
        onChange={async (e) => {
          let f = e.target.files?.[0]
          e.target.value = '' // so picking the same file again still fires
          if (!f) return
          try {
            if (f.type === 'image/svg+xml') f = await svgToPng(f)
          } catch {
            return onError(`Couldn't read that SVG for the ${label.toLowerCase()}. Save it as PNG or JPG and try again.`)
          }
          if (!EVENT_IMAGE_TYPES.includes(f.type)) return onError(`The ${label.toLowerCase()} must be a JPG, PNG or WebP image.`)
          if (f.size > EVENT_IMAGE_MAX_BYTES) return onError(`The ${label.toLowerCase()} is over 15 MB. Choose a smaller image.`)
          onError('')
          setPending(f)
        }}
      />
    </label>
    </>
  )
}

const GALLERY_MAX = 10 // matches the check in migration 20261209000000

/**
 * A carousel image: already saved (path) or just picked (file). `ratio` is its own
 * width/height: the crop shape for a new one, measured once loaded for a saved one.
 */
type GalleryItem = { url: string; path?: string; file?: File; ratio?: number }

/** True when a carousel image is not the cover's shape (so the card would change size mid-swipe). */
const offShape = (it: GalleryItem, shape: CoverShape) => it.ratio !== undefined && Math.abs(it.ratio - shape.value) >= 0.02

/**
 * More images after the cover, shown as a carousel on Home and Registration. Order is the
 * carousel order. Each is cropped to the cover's shape, one at a time, so every slide of the
 * carousel is the same size as the cover. `shape` is the cover's: null until there is a cover
 * of an allowed shape, and then images can't be added yet.
 */
function GalleryPicker({
  items,
  shape,
  cover,
  onChange,
  onError,
}: {
  items: GalleryItem[]
  shape: CoverShape | null
  /** Why there's no shape yet: no cover, its shape still being read, or not 9:16 / 3:4. */
  cover: 'none' | 'loading' | 'other'
  onChange: (items: GalleryItem[]) => void
  onError: (message: string) => void
}) {
  // Picked and checked, cropped in turn; the head of the queue is in the crop dialog.
  const [queue, setQueue] = useState<File[]>([])
  const [total, setTotal] = useState(0)
  const next = () => setQueue((q) => q.slice(1))
  const move = (i: number, d: number) => {
    const next = [...items]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onChange(next)
  }
  const btn =
    'flex h-7 w-7 items-center justify-center rounded-full bg-night/70 text-[13px] text-chalk backdrop-blur-sm transition-colors hover:bg-night disabled:opacity-30'
  const tile = 'relative aspect-[var(--cover-ratio)] overflow-hidden rounded-lg bg-band'
  return (
    <div style={{ '--cover-ratio': shape?.value ?? 3 / 4 } as CSSProperties}>
      {shape && queue.length > 0 && (
        <CropDialog
          // A fresh dialog per image, so each starts centred.
          key={`${total - queue.length}-${queue[0].name}`}
          file={queue[0]}
          spec={{ aspect: shape.value, maxSize: 2000, type: 'image/jpeg' }}
          title={total > 1 ? `Carousel image ${total - queue.length + 1} of ${total}` : 'Carousel image'}
          onDone={(cropped) => {
            if (cropped) onChange([...items, { url: URL.createObjectURL(cropped), file: cropped, ratio: shape.value }])
            next() // Cancel skips just this one
          }}
          onUnreadable={() => {
            onError(`Couldn't open ${queue[0].name} to crop it. Save it as JPG or PNG and add it again.`)
            next()
          }}
        />
      )}
      <span className="mb-1 block text-sm font-normal">More images (optional)</span>
      <p className="mb-3 text-[13px] text-faint">
        Shown after the cover as a carousel on Home and Registration, in this order. Up to {GALLERY_MAX}.{' '}
        {shape
          ? `Each is cropped to ${shape.label}, the same shape as the cover.`
          : cover === 'loading'
            ? 'Checking the cover’s shape…'
            : cover === 'other'
              ? 'Upload the cover again as 9:16 or 3:4 to add images; they take its shape.'
              : 'Add the cover first: these images are cropped to its shape.'}
      </p>
      <div className="grid grid-cols-3 gap-3">
        {items.map((it, i) => (
          <div key={it.url} className={cx(tile, shape && offShape(it, shape) && 'ring-2 ring-[#dc2626]')}>
            <img src={it.url} alt={`Carousel image ${i + 2}`} className="h-full w-full object-cover" />
            {shape && offShape(it, shape) && (
              <span className="absolute inset-x-1.5 top-10 rounded bg-[#dc2626] px-1.5 py-0.5 text-center text-[11px] font-medium text-white">
                Not {shape.label}: remove it
              </span>
            )}
            <span className="absolute left-1.5 top-1.5 rounded-full bg-night/70 px-2 py-0.5 text-[11px] font-medium text-chalk">{i + 2}</span>
            <button type="button" aria-label={`Remove image ${i + 2}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className={cx(btn, 'absolute right-1.5 top-1.5')}>
              ✕
            </button>
            <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
              <button type="button" aria-label={`Move image ${i + 2} earlier`} disabled={i === 0} onClick={() => move(i, -1)} className={btn}>
                ←
              </button>
              <button type="button" aria-label={`Move image ${i + 2} later`} disabled={i === items.length - 1} onClick={() => move(i, 1)} className={btn}>
                →
              </button>
            </div>
          </div>
        ))}
        {items.length < GALLERY_MAX && (
          <label
            className={cx(
              tile,
              'flex items-center justify-center border border-dashed border-faint p-2 text-center text-sm text-faint transition-colors',
              shape ? 'cursor-pointer hover:border-ink' : 'cursor-not-allowed opacity-50',
            )}
          >
            ↑ Add images
            <input
              type="file"
              multiple
              disabled={!shape || queue.length > 0}
              accept={EVENT_IMAGE_TYPES.join(',')}
              className="sr-only"
              onChange={(e) => {
                const picked = [...(e.target.files ?? [])]
                e.target.value = '' // so picking the same files again still fires
                if (!picked.length) return
                const bad = picked.find((f) => !EVENT_IMAGE_TYPES.includes(f.type))
                if (bad) return onError(`${bad.name} isn't a JPG, PNG or WebP image.`)
                const big = picked.find((f) => f.size > EVENT_IMAGE_MAX_BYTES)
                if (big) return onError(`${big.name} is over 15 MB. Choose a smaller image.`)
                const room = GALLERY_MAX - items.length
                onError(picked.length > room ? `Only ${GALLERY_MAX} images fit in the carousel; cropping the first ${room}.` : '')
                const take = picked.slice(0, room)
                setTotal(take.length)
                setQueue(take)
              }}
            />
          </label>
        )}
      </div>
    </div>
  )
}

/** Uploads an event image to the public-media bucket and returns its storage path. */
async function uploadEventImage(file: File, kind: 'cover' | 'qr' | 'gallery') {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `events/${kind}-${newId()}.${ext}`
  const { error } = await supabase.storage.from('public-media').upload(path, file, { contentType: file.type })
  if (error) throw error
  return path
}

/**
 * Invite specific runners past "Registrations closed" or a full run. No links: the
 * invite shows on that runner's Registration page and only their account can use it.
 */
function InvitesCard({ eventId, closed }: { eventId: string; closed: boolean }) {
  const [invites, setInvites] = useState<Invite[] | undefined>(undefined)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<RunnerOption[]>([])
  const [searching, setSearching] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = () =>
    fetchInvites(eventId).then((rows) => {
      if (rows === null) setError("Couldn't load invites. Has the personal_invites migration been run?")
      setInvites(rows ?? [])
    })
  useEffect(() => {
    setInvites(undefined)
    setError('')
    setNotice('')
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when switching runs
  }, [eventId])

  // Search as the admin types (short pause so it isn't one request per key).
  useEffect(() => {
    if (query.trim().length < 2) return setResults([])
    setSearching(true)
    const id = window.setTimeout(() => searchRunners(query).then((r) => (setResults(r), setSearching(false))), 250)
    return () => window.clearTimeout(id)
  }, [query])

  const pendingFor = new Set((invites ?? []).filter((i) => !i.usedAt).map((i) => i.forUserId))

  async function invite(r: RunnerOption) {
    setBusy(r.id)
    setError('')
    const ok = await createInvite(eventId, r)
    setBusy(null)
    if (!ok) return setError(`Couldn't invite ${r.name}. Check your internet and try again.`)
    setQuery('')
    setResults([])
    setNotice(`✓ ${r.name} is invited. It shows on their Registration page.`)
    load()
  }

  return (
    <Card className="mt-6">
      <p className="eyebrow">Invite runners</p>
      <p className="mt-3 max-w-[620px] text-sm text-muted">
        Let a runner register even when registrations are closed or the run is full. The invite shows on their
        Registration page when they sign in, and only works for their account, once.
        {closed ? '' : ' Registrations are open right now, so anyone can already register.'}
      </p>

      <div className="relative mt-6 max-w-[560px]">
        <input
          aria-label="Find a runner"
          placeholder="Find a runner by name, email or phone"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-12 w-full rounded-lg bg-band px-4 text-sm font-normal outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/60"
        />
        {query.trim().length >= 2 && (
          <div className="mt-2 overflow-hidden rounded-lg border border-line">
            {searching && results.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">Searching…</p>
            ) : results.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">No runner matches. They need to have signed in to the site once.</p>
            ) : (
              results.map((r) => (
                <div key={r.id} className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.name}</p>
                    <p className="truncate text-xs text-faint">
                      {r.email}
                      {r.phone && r.phone !== '0000000000' ? ` · +91 ${formatPhone(r.phone)}` : ''}
                    </p>
                  </div>
                  {pendingFor.has(r.id) ? (
                    <span className="text-xs text-faint">Already invited</span>
                  ) : (
                    <Button type="button" disabled={busy === r.id} onClick={() => invite(r)} className="h-10 px-5 text-sm">
                      {busy === r.id ? 'Inviting…' : 'Invite'}
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {notice && <p className="mt-4 text-sm">{notice}</p>}
      {error && (
        <div className="mt-5">
          <FormBanner>{error}</FormBanner>
        </div>
      )}
      {invites === undefined ? (
        <p className="py-6 text-sm text-muted">Loading invites…</p>
      ) : invites.length > 0 ? (
        <table className="mt-6 w-full text-left text-sm">
          <tbody className="divide-y divide-line">
            {invites.map((i) => (
              <tr key={i.id}>
                <td className="py-3 font-medium">{i.forUser ?? i.label}</td>
                <td className="py-3 text-muted">
                  {i.usedAt ? `Registered · ${formatDateTime(i.usedAt)}` : `Invited ${formatDateTime(i.createdAt)} · not registered yet`}
                </td>
                <td className="py-3 text-right">
                  {!i.usedAt && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (await revokeInvite(i.id)) load()
                        else setError("Couldn't remove that invite. Try again.")
                      }}
                      className="text-muted underline-offset-4 hover:underline"
                    >
                      Remove invite
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        !error && <p className="mt-6 text-sm text-faint">No one invited to this run yet.</p>
      )}
    </Card>
  )
}

const blankEvent = () => ({
  title: '',
  date: '',
  time: '07:00',
  place: '',
  map: '',
  dist: [5, 3] as Distance[], // 15 / 10 KM ticked on long-run days
  warmup: false,
  warmupKm: '2', // the box's starting value once Warm-up run is ticked
  fee: '',
  details: '',
  upi: payment.upiId,
  max: '',
  open: true,
})
const blankHighlights = () => [0, 1, 2].map(() => ({ title: '', detail: '' }))

function EventTab() {
  // Opens the next upcoming run for editing (or a blank form when there is none).
  const [f, setF] = useState(blankEvent)
  // `ratio`: the crop shape for a new cover, measured once loaded for a saved one.
  const [cover, setCover] = useState<{ url: string; file?: File; ratio?: number } | null>(null)
  const [gallery, setGallery] = useState<GalleryItem[]>([])
  // Up to three highlights for the Home card; rows left blank are not shown.
  const [highlights, setHighlights] = useState(blankHighlights)
  const setHighlight = (i: number, key: 'title' | 'detail', value: string) =>
    setHighlights((h) => h.map((row, j) => (j === i ? { ...row, [key]: value } : row)))
  const [qr, setQr] = useState<{ url: string; file?: File } | null>(null)
  // The run being edited; null for a new one. Saving updates it instead of adding another.
  const [eventId, setEventId] = useState<string | null>(null)
  const [status, setStatus] = useState<'draft' | 'published' | null>(null)
  const [paths, setPaths] = useState<{ cover?: string; qr?: string }>({})
  const [events, setEvents] = useState<AdminEventOption[] | undefined>(undefined)
  // The run waiting for "Delete run" in the confirm dialog.
  const [deleting, setDeleting] = useState<AdminEventOption | null>(null)
  const [sharing, setSharing] = useState<AdminEventOption | null>(null)
  const [removing, setRemoving] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState('')
  // The ✓ confirmation (published / draft saved / deleted) clears itself after 10 seconds;
  // a newer one restarts the clock.
  useEffect(() => {
    if (!saved) return
    const id = window.setTimeout(() => setSaved(''), 10_000)
    return () => window.clearTimeout(id)
  }, [saved])
  const [error, setError] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const registered = events?.find((e) => e.id === eventId)?.registered ?? 0
  const feeOk = /^\d{1,6}$/.test(f.fee)
  const maxFormatOk = !f.max || /^[1-9]\d{0,4}$/.test(f.max)
  // The limit can go up any time, but not below the runners already in.
  const maxBelowRegistered = !!f.max && maxFormatOk && Number(f.max) < registered
  const maxOk = maxFormatOk && !maxBelowRegistered
  // The cover's shape (9:16 or 3:4) sets the carousel's; images of another shape block a save.
  const coverShape = cover?.ratio !== undefined ? coverShapeOf(cover.ratio) : null
  const wrongShape = coverShape ? gallery.flatMap((it, i) => (offShape(it, coverShape) ? [i + 2] : [])) : []
  // A draft still needs what the database requires; publishing also needs a distance and a cover.
  // Listed by name so the message says exactly what's left, and each field can light up red.
  const REQUIRED = {
    title: { missing: !f.title.trim(), name: 'event title', hint: 'Enter the event title' },
    date: { missing: !f.date, name: 'date', hint: 'Choose the date' },
    place: { missing: !f.place.trim(), name: 'meeting point', hint: 'Enter where runners meet' },
    fee: { missing: !feeOk, name: 'fee', hint: 'Enter the fee (0 for a free run)' },
    distance: { missing: !f.dist.length && !f.warmup, name: 'a distance (15, 10, 5 or 3 KM, or a warm-up run)', hint: 'Pick at least one distance' },
    // A whole number of km within the database's check (migration 20261209120000).
    warmup: {
      missing: f.warmup && !(/^\d{1,2}$/.test(f.warmupKm) && +f.warmupKm >= WARMUP_MIN_KM && +f.warmupKm <= WARMUP_MAX_KM),
      name: `the warm-up distance (${WARMUP_MIN_KM}–${WARMUP_MAX_KM} km)`,
      hint: `Enter the warm-up km, a whole number from ${WARMUP_MIN_KM} to ${WARMUP_MAX_KM}`,
    },
    cover: { missing: !cover, name: 'cover image', hint: 'Choose a cover image' },
  }
  type Req = keyof typeof REQUIRED
  const DRAFT_FIELDS: Req[] = ['title', 'date', 'place', 'fee', 'warmup']
  const PUBLISH_FIELDS: Req[] = [...DRAFT_FIELDS, 'distance', 'cover']
  const missingFor = (fields: Req[]) => fields.filter((k) => REQUIRED[k].missing)
  const draftMissing = missingFor(DRAFT_FIELDS).map((k) => REQUIRED[k].name)
  const publishMissing = missingFor(PUBLISH_FIELDS).map((k) => REQUIRED[k].name)
  const draftErrs = draftMissing.length > 0 || !maxOk
  const publishErrs = publishMissing.length > 0 || !maxOk
  // Set when Publish / Save draft is pressed; from then on missing fields show red.
  const [tried, setTried] = useState<'publish' | 'draft' | null>(null)
  const bad = (k: Req) => !!tried && (tried === 'publish' ? PUBLISH_FIELDS : DRAFT_FIELDS).includes(k) && REQUIRED[k].missing
  const redRing = '[&_input]:ring-2 [&_input]:ring-[#dc2626] [&_textarea]:ring-2 [&_textarea]:ring-[#dc2626]'
  const Hint = ({ k }: { k: Req }) =>
    bad(k) ? <p role="alert" className="mt-2 text-[13px] font-medium text-[#dc2626]">! {REQUIRED[k].hint}</p> : null

  function edit(ev: AdminEventOption | null, duplicate = false) {
    setSaved('')
    setError('')
    setTried(null)
    if (!ev) {
      setF(blankEvent())
      setHighlights(blankHighlights())
      setCover(null)
      setGallery([])
      setQr(null)
      setPaths({})
      setEventId(null)
      setStatus(null)
      return
    }
    setF({
      title: ev.title,
      date: duplicate ? '' : ev.date,
      time: ev.startTime,
      place: ev.meetingPoint,
      map: ev.mapUrl ?? '',
      dist: inOrder(ev.distances),
      warmup: ev.warmupKm !== null,
      warmupKm: String(ev.warmupKm ?? 2),
      fee: String(ev.feeInr),
      details: ev.details,
      upi: ev.upiId ?? '',
      max: ev.maxRunners ? String(ev.maxRunners) : '',
      open: ev.registrationOpen,
    })
    setHighlights([0, 1, 2].map((i) => ev.highlights[i] ?? { title: '', detail: '' }))
    const coverUrl = ev.coverPath ? publicMediaUrl(ev.coverPath) : null
    const saved = ev.galleryPaths.map((path) => ({ url: publicMediaUrl(path), path }))
    setCover(coverUrl ? { url: coverUrl } : null)
    setGallery(saved)
    // Their shapes, for locking the carousel to the cover's; only applied if still showing.
    if (coverUrl) {
      loadImageRatio(coverUrl).then((r) => r !== null && setCover((c) => (c?.url === coverUrl ? { ...c, ratio: r } : c)))
    }
    saved.forEach((it) =>
      loadImageRatio(it.url).then((r) => r !== null && setGallery((g) => g.map((x) => (x.url === it.url ? { ...x, ratio: r } : x)))),
    )
    setQr(ev.qrPath ? { url: publicMediaUrl(ev.qrPath) } : null)
    setPaths({ cover: ev.coverPath ?? undefined, qr: ev.qrPath ?? undefined })
    setEventId(duplicate ? null : ev.id)
    setStatus(duplicate ? null : ev.status)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const reloadEvents = () => fetchAdminEvents().then((es) => (setEvents(es), es))
  useEffect(() => {
    // Opens on a blank "New event"; existing runs are edited from "All events".
    reloadEvents()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening the tab
  }, [])

  async function publish(e: FormEvent, mode: 'publish' | 'draft') {
    e.preventDefault()
    setSaved('')
    setTried(mode)
    if (mode === 'publish' ? publishErrs : draftErrs) {
      return setError(
        maxBelowRegistered
          ? `Max runners can't be lower than the ${registered} already registered.`
          : !maxFormatOk
            ? 'Max runners must be a whole number, or left empty for no limit.'
            : `Still needed: ${(mode === 'publish' ? publishMissing : draftMissing).join(', ')}.`,
      )
    }
    if (wrongShape.length && coverShape) {
      const one = wrongShape.length === 1
      return setError(
        `Carousel image${one ? '' : 's'} ${wrongShape.slice(0, -1).join(', ')}${one ? '' : ' and '}${wrongShape.at(-1)} ${one ? "isn't" : "aren't"} ${coverShape.label} like the cover. ` +
          `Remove ${one ? 'it' : 'them'}, then add ${one ? 'it' : 'them'} again to crop to ${coverShape.label}.`,
      )
    }
    setError('')
    setBusy(true)
    try {
      // Upload only images that changed since the last save.
      const coverPath = cover?.file && !paths.cover ? await uploadEventImage(cover.file, 'cover') : paths.cover
      const qrPath = qr?.file && !paths.qr ? await uploadEventImage(qr.file, 'qr') : paths.qr
      setPaths({ cover: coverPath, qr: qrPath })
      const galleryItems = await Promise.all(
        gallery.map(async (it) => (it.path ? it : { ...it, path: await uploadEventImage(it.file!, 'gallery') })),
      )
      setGallery(galleryItems) // a retry after a failed save doesn't upload them again
      const row = {
        title: f.title.trim(),
        details: f.details.trim(),
        event_date: f.date,
        start_time: f.time || '07:00',
        meeting_point: f.place.trim(),
        map_url: f.map.trim() || null,
        distances: inOrder(f.dist),
        // Only sent when there's a warm-up to save or remove, so runs without one still save on a
        // database that hasn't had the warm-up migration yet.
        ...(f.warmup || events?.find((ev) => ev.id === eventId)?.warmupKm
          ? { warmup_km: f.warmup ? Number(f.warmupKm) : null }
          : {}),
        fee_inr: Number(f.fee),
        upi_id: f.upi.trim() || null,
        cover_path: coverPath ?? null,
        qr_path: qrPath ?? null,
        // Only sent when there are images to save or remove, so runs without a carousel still
        // save on a database that hasn't had the event_gallery migration yet.
        ...(galleryItems.length || events?.find((ev) => ev.id === eventId)?.galleryPaths.length
          ? { gallery_paths: galleryItems.map((it) => it.path!) }
          : {}),
        max_runners: f.max ? Number(f.max) : null,
        registration_open: f.open,
        status: mode === 'publish' ? 'published' : 'draft',
        highlights: highlights
          .map((h) => ({ title: h.title.trim(), detail: h.detail.trim() }))
          .filter((h) => h.title),
      }
      const query = eventId
        ? supabase.from('events').update(row).eq('id', eventId).select('id').single()
        : supabase.from('events').insert(row).select('id').single()
      const { data, error: dbError } = await query
      if (dbError) throw dbError
      reloadEvents()
      if (mode === 'publish') {
        // Start the next one from a clean form; the run lives on under "All events" → Edit.
        edit(null)
        setSaved(`${row.title} is live on Home. To change it, use Edit under All events below.`)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        // A draft is work in progress, so keep it open.
        setEventId(data.id)
        setStatus('draft')
        setSaved('Draft saved (not shown on Home)')
      }
    } catch (err) {
      console.error(err)
      const msg = (err as { message?: string }).message ?? ''
      setError(
        /mime type|file type|not supported/i.test(msg)
          ? 'The cover or QR image must be a JPG, PNG or WebP. Choose it again in one of those formats.'
          : /maximum allowed size|too large|exceeded/i.test(msg)
            ? 'The cover or QR image is too large. Choose one under 15 MB.'
            : /highlights/.test(msg)
              ? "The database isn't ready for highlights yet. Run the event_highlights migration in Supabase, then try again."
              : /gallery_paths/.test(msg)
                ? "The database isn't ready for carousel images yet. Run the event_gallery migration in Supabase, then try again."
              : /row-level security|permission/i.test(msg)
                ? 'Only admins can save events. Sign in with an admin account.'
                : `Couldn't save the event: ${msg || 'check your internet and try again.'}`,
      )
    } finally {
      setBusy(false)
    }
  }

  const editing = events?.find((e) => e.id === eventId)
  const today = new Date().toISOString().slice(0, 10)
  return (
    <>
      <Card>
        {/* At the top, since publishing clears the form and scrolls back up. */}
        {saved && <p className="mb-6 animate-rise rounded-lg bg-band px-5 py-4 text-sm">✓ {saved}</p>}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">
              {editing ? `Run ${editing.batch} · ${editing.status === 'published' ? 'live on the site' : 'draft'}` : 'Run number · automatic'}
            </p>
            <h2 className="mt-3 text-[34px] font-light leading-none tracking-[-0.025em] md:text-[48px]">{editing ? 'Edit event' : 'New event'}</h2>
          </div>
          {eventId && (
            <button type="button" onClick={() => edit(null)} className="mb-1 text-sm underline underline-offset-4 md:mr-auto md:ml-8">
              + New event
            </button>
          )}
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            Registrations open
            <input type="checkbox" checked={f.open} onChange={(e) => setF({ ...f, open: e.target.checked })} className="peer sr-only" />
            <span className="relative h-6 w-11 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-page after:transition-transform peer-checked:bg-ink peer-checked:after:translate-x-5" />
          </label>
        </div>
        <form noValidate onSubmit={(e) => publish(e, 'publish')} className="grid grid-cols-12 gap-x-6 gap-y-5">
          <div className="col-span-12 space-y-5 md:col-span-7">
            <div>
              <TextField label="Event title" value={f.title} onChange={set('title')} maxLength={80} className={cx(bad('title') && redRing)} />
              <Hint k="title" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <TextField label="Date" type="date" value={f.date} onChange={set('date')} className={cx(bad('date') && redRing)} />
                <Hint k="date" />
              </div>
              <TextField label="Start time" type="time" value={f.time} onChange={set('time')} />
            </div>
            <div>
              <TextField label="Meeting point" value={f.place} onChange={set('place')} className={cx(bad('place') && redRing)} />
              <Hint k="place" />
            </div>
            <TextField label="Map link (optional)" type="url" placeholder="https://maps.google.com/…" value={f.map} onChange={set('map')} />
            <div>
              {/* Distances: 5 / 3 KM on usual days, 10 / 15 KM for long runs. */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {DISTANCES.map((d) => (
                  <label
                    key={d}
                    className={cx(
                      'flex h-14 cursor-pointer items-center gap-3 rounded-lg bg-band px-5 text-[15px]',
                      bad('distance') && 'ring-2 ring-[#dc2626]',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={f.dist.includes(d)}
                      onChange={(e) => setF({ ...f, dist: e.target.checked ? inOrder([...f.dist, d]) : f.dist.filter((x) => x !== d) })}
                      className="h-4 w-4 accent-ink"
                    />
                    {d} KM
                  </label>
                ))}
              </div>
              {/* Warm-up run: one more choice for runners, its km set here; then the fee. */}
              <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-4">
                <label
                  className={cx(
                    'col-span-2 flex h-14 cursor-pointer items-center gap-3 rounded-lg bg-band px-5 text-[15px]',
                    bad('distance') && 'ring-2 ring-[#dc2626]',
                  )}
                >
                  <input type="checkbox" checked={f.warmup} onChange={(e) => setF({ ...f, warmup: e.target.checked })} className="h-4 w-4 accent-ink" />
                  Warm-up run (km)
                </label>
                <TextField
                  label=""
                  aria-label="Warm-up run distance in km"
                  inputMode="numeric"
                  placeholder="km"
                  disabled={!f.warmup}
                  value={f.warmup ? f.warmupKm : ''}
                  // Whole km only: "2 km" or "2.5" become 2.
                  onChange={(e) => setF({ ...f, warmupKm: e.target.value.replace(/\.\d*/, '').replace(/\D/g, '').slice(0, 2) })}
                  className={cx('[&>label]:hidden', f.warmup ? '' : 'opacity-50', bad('warmup') && redRing)}
                />
                <TextField
                  label=""
                  aria-label="Fee in rupees"
                  inputMode="numeric"
                  placeholder="Fee ₹"
                  value={f.fee ? `₹${f.fee}` : ''}
                  // Digits only, so "₹129", "129.00" or "129 " all become 129.
                  onChange={(e) => setF({ ...f, fee: e.target.value.replace(/\.\d*$/, '').replace(/\D/g, '').slice(0, 6) })}
                  className={cx('col-span-3 [&>label]:hidden sm:col-span-1', bad('fee') && redRing)}
                />
              </div>
              <Hint k="distance" />
              <Hint k="warmup" />
              <Hint k="fee" />
              {!bad('fee') && (
                <p className="mt-2 text-xs text-faint">
                  {f.fee === '0' ? 'Free run: runners register without paying or uploading a screenshot.' : 'Enter 0 for a free run.'}
                </p>
              )}
            </div>
            <div>
              <label className="mb-2 block text-sm font-normal" htmlFor="details">
                Run details
              </label>
              <p className="-mt-1 mb-2 text-xs text-faint">
                Shown at the top of the Registration page exactly as typed: line breaks and emoji are kept. {f.details.length}/2000
              </p>
              <textarea
                id="details"
                rows={10}
                maxLength={2000}
                value={f.details}
                onChange={set('details')}
                className="w-full resize-y rounded-lg bg-band px-6 py-4 text-base font-normal outline-none focus:ring-2 focus:ring-ink/60"
              />
            </div>
            <div>
              <p className="text-sm font-normal">Highlights (optional)</p>
              <p className="mb-3 mt-1 text-xs text-faint">Shown on the Home card under the date. Leave a row empty to hide it.</p>
              <div className="space-y-3">
                {highlights.map((h, i) => (
                  <div key={i} className="grid grid-cols-2 gap-3">
                    <input
                      aria-label={`Highlight ${i + 1} title`}
                      placeholder={['Sharp 7:00 AM', 'Harbour Loop', 'Verified Entry'][i]}
                      maxLength={30}
                      value={h.title}
                      onChange={(e) => setHighlight(i, 'title', e.target.value)}
                      className="h-12 rounded-lg bg-band px-4 text-[15px] font-normal outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/60"
                    />
                    <input
                      aria-label={`Highlight ${i + 1} detail`}
                      placeholder={['Warm-up starts 6:45 AM', 'Flat, paced, hydration', 'UPI proof & instant check'][i]}
                      maxLength={40}
                      value={h.detail}
                      onChange={(e) => setHighlight(i, 'detail', e.target.value)}
                      className="h-12 rounded-lg bg-band px-4 text-[15px] font-normal outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/60"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="col-span-12 space-y-5 md:col-span-5">
            <div className={cx(bad('cover') && '[&_label>span:nth-of-type(2)]:border-2 [&_label>span:nth-of-type(2)]:border-solid [&_label>span:nth-of-type(2)]:border-[#dc2626]')}>
              <ImagePicker
                label="Cover image"
                value={cover?.url ?? null}
                onChange={(url, file, ratio) => {
                  setCover({ url, file, ratio })
                  setPaths((p) => ({ ...p, cover: undefined }))
                }}
                onError={setError}
                crop={CROPS.cover}
                mustCrop
              />
              <Hint k="cover" />
            </div>
            <GalleryPicker items={gallery} shape={coverShape} cover={!cover ? 'none' : cover.ratio === undefined ? 'loading' : 'other'} onChange={setGallery} onError={setError} />
            <div className="flex gap-5">
              <ImagePicker
                label="Payment QR code"
                value={qr?.url ?? null}
                onChange={(url, file) => {
                  setQr({ url, file })
                  setPaths((p) => ({ ...p, qr: undefined }))
                }}
                onError={setError}
                crop={CROPS.qr}
                square
              />
              <div className="flex-1 space-y-5">
                <TextField label="UPI ID (optional)" value={f.upi} onChange={set('upi')} />
                <div>
                  <TextField
                    label="Max runners (optional)"
                    inputMode="numeric"
                    placeholder="No limit"
                    value={f.max}
                    onChange={(e) => setF({ ...f, max: e.target.value.replace(/\D/g, '') })}
                    error={maxBelowRegistered ? `Can't be lower than the ${registered} already registered` : ''}
                  />
                  {eventId && !maxBelowRegistered && (
                    <p className="mt-2 text-xs text-faint">
                      {registered} registered
                      {f.max && maxFormatOk ? ` · ${Math.max(0, Number(f.max) - registered)} spots left` : ''}
                      {' · '}raise it any time
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="col-span-12 flex flex-wrap items-center gap-3 border-t border-line pt-6">
            <Button type="submit" arrow={!busy} disabled={busy}>
              {busy ? 'Saving…' : status === 'published' ? 'Save changes' : 'Publish event'}
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={(e) => publish(e, 'draft')}>
              Save draft
            </Button>
            {/* New run: wipe what's been typed. Existing run: put back what's saved (never blank a live run). */}
            <button
              type="button"
              disabled={busy}
              onClick={() => edit(editing ?? null)}
              className="ml-auto text-sm text-muted underline underline-offset-4 hover:text-ink disabled:opacity-40"
            >
              {editing ? 'Discard changes' : 'Clear form'}
            </button>
          </div>
          {error && (
            <div className="col-span-12">
              <FormBanner>{error}</FormBanner>
            </div>
          )}
        </form>
      </Card>

      {eventId && status === 'published' && <InvitesCard eventId={eventId} closed={!f.open || (!!f.max && registered >= Number(f.max))} />}

      <Card className="mt-6">
        <p className="eyebrow">All events</p>
        {events === undefined ? (
          <p className="py-6 text-sm text-muted">Loading runs…</p>
        ) : events.length === 0 ? (
          <p className="py-6 text-sm text-muted">No runs yet. Fill in the form above to post the first one.</p>
        ) : (
          <table className="mt-4 w-full text-left text-sm">
            <tbody className="divide-y divide-line">
              {events.map((e) => (
                <tr key={e.id} className={cx(e.id === eventId && 'bg-band')}>
                  <td className="w-24 whitespace-nowrap py-4 pl-2 font-display text-lg font-semibold text-numeral">Run {e.batch}</td>
                  <td className="py-4">{e.title}</td>
                  <td className="py-4 text-muted">{formatLongDate(e.date)}</td>
                  <td className="py-4 text-muted">{distancesLabel(e)}</td>
                  <td className="py-4 text-muted">
                    {e.registered}
                    {e.maxRunners ? ` / ${e.maxRunners}` : ''} registered
                  </td>
                  <td className="py-4 text-muted">
                    {e.status === 'draft' ? 'Draft' : e.date < today ? 'Past' : e.registrationOpen ? 'Upcoming' : 'Upcoming · closed'}
                  </td>
                  <td className="py-4 pr-2 text-right">
                    <button type="button" onClick={() => edit(e)} className="mr-5 underline-offset-4 hover:underline">
                      Edit
                    </button>
                    <button type="button" onClick={() => edit(e, true)} className="mr-5 underline-offset-4 hover:underline">
                      Duplicate
                    </button>
                    {/* A run people can still sign up for: its public link, ready for WhatsApp. */}
                    {e.status === 'published' && !runIsOver(e.date, e.startTime) && (
                      <button type="button" onClick={() => setSharing(e)} className="mr-5 underline-offset-4 hover:underline">
                        Share
                      </button>
                    )}
                    <button type="button" onClick={() => setDeleting(e)} className="text-[#dc2626] underline-offset-4 hover:underline">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {sharing && <ShareRunDialog run={sharing} onClose={() => setSharing(null)} />}
      {deleting &&
        createPortal(
          <div role="dialog" aria-modal="true" aria-labelledby="delete-run-title" className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-night/70 p-4 md:items-center" onClick={() => !removing && setDeleting(null)}>
            <div className="my-auto w-full max-w-[460px] rounded-2xl bg-page p-6 md:p-8" onClick={(ev) => ev.stopPropagation()}>
              <p className="eyebrow text-faint">Delete run</p>
              <h3 id="delete-run-title" className="mt-3 text-[26px] font-light leading-tight">
                Delete {deleting.title}?
              </h3>
              <p className="mt-3 text-[15px] leading-6 text-muted">
                {deleting.registered > 0 ? (
                  <>
                    This also deletes its <span className="font-medium text-ink">{deleting.registered} registration{deleting.registered === 1 ? '' : 's'}</span>,
                    their payment screenshots and any invites.{' '}
                  </>
                ) : (
                  'No one has registered for it yet. '
                )}
                It disappears from the site straight away. Runners' accounts are not affected.
              </p>
              <p className="mt-3 text-sm font-medium text-[#dc2626]">This can't be undone.</p>
              {deleteError && (
                <div className="mt-4">
                  <FormBanner>{deleteError}</FormBanner>
                </div>
              )}
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={removing}
                  onClick={async () => {
                    setRemoving(true)
                    setDeleteError('')
                    const res = await deleteEvent(deleting)
                    setRemoving(false)
                    if (!res.ok) return setDeleteError(`Couldn't delete the run: ${res.error}`)
                    if (deleting.id === eventId) edit(null)
                    setSaved(`${deleting.title} was deleted.`)
                    setDeleting(null)
                    reloadEvents()
                  }}
                  className="h-14 rounded-lg bg-[#dc2626] px-8 text-[15px] font-medium text-white transition-colors hover:bg-[#b91c1c] disabled:opacity-50"
                >
                  {removing ? 'Deleting…' : 'Delete run'}
                </button>
                <Button type="button" variant="outline" disabled={removing} onClick={() => setDeleting(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

/** The runner's profile photo, or their initials when they haven't added one. */
function RunnerAvatar({ name, src, size = 40 }: { name: string; src: string | null; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-line font-display text-xs font-semibold text-muted"
      style={{ width: size, height: size }}
    >
      {src ? <img src={src} alt={`${name}'s profile photo`} referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : initialsOf(name)}
    </span>
  )
}

function ProofViewer({
  reg,
  feeInr,
  runOver,
  onClose,
  onSet,
  onReset,
  startConfirming = false,
}: {
  reg: AdminRegistrant
  feeInr: number
  /** The run is over: deleting is cleanup and emails nobody. */
  runOver: boolean
  onClose: () => void
  onSet: (s: Status) => void
  /** Deletes the registration so the runner can register again; resolves false if it failed. */
  onReset: () => Promise<boolean>
  /** Opened from the row's Delete button: go straight to the "Reset … registration?" question. */
  startConfirming?: boolean
}) {
  const [confirming, setConfirming] = useState(startConfirming)
  const [resetting, setResetting] = useState(false)
  const [resetError, setResetError] = useState('')
  const firstName = reg.name.trim().split(/\s+/)[0]
  return createPortal(
    // Phones: screenshot above the details, scrolling when taller than the screen (items-start +
    // my-auto centres it when it fits). md+: side by side as before.
    <div role="dialog" aria-modal="true" aria-label={`Payment proof from ${reg.name}`} className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-night/80 p-3 md:items-center md:p-8" onClick={onClose}>
      <div className="relative my-auto flex w-full max-w-4xl flex-col gap-5 rounded-2xl bg-page p-5 md:max-h-full md:flex-row md:gap-8 md:p-8" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-page/90 text-lg leading-none shadow-sm md:hidden"
        >
          ×
        </button>
        {reg.proof ? (
          <img src={reg.proof} alt={`Payment screenshot from ${reg.name}`} className="max-h-[45vh] w-full rounded-lg bg-band object-contain md:max-h-[70vh] md:w-1/2" />
        ) : (
          <div className="flex min-h-[140px] w-full items-center justify-center rounded-lg bg-band text-sm text-faint md:min-h-[320px] md:w-1/2">No screenshot</div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="eyebrow">Payment proof</p>
          <div className="mt-3 flex items-center gap-4">
            <RunnerAvatar name={reg.name} src={reg.avatar} size={56} />
            <h3 className="min-w-0 break-words text-[24px] font-light leading-tight md:text-[30px]">{reg.name}</h3>
          </div>
          <p className="mt-2 text-sm text-muted">
            {kmLabel(reg.km, reg.warmup)} · fee due <span className="font-display font-semibold text-ink">₹{feeInr}</span>
          </p>
          <div className="mt-4">
            <StatusChip status={reg.status} />
          </div>
          {confirming ? (
            // Reset deletes the registration and its screenshot, so ask once more.
            <div className="mt-6 rounded-xl border border-line p-4 md:mt-auto md:p-5">
              <p className="text-[15px]">Reset {reg.name}'s registration?</p>
              <p className="mt-1 text-sm text-muted">
                It's removed along with the payment screenshot, so {firstName} can register for this run again.
              </p>
              {/* The database emails a runner who'd been confirmed (migration 20261210120000). */}
              {reg.confirmationSent && reg.status !== 'rejected' && !runOver && (
                <p className="mt-2 text-sm text-ink">
                  {firstName} was sent a confirmation email, so they'll also get a short email saying their registration was cancelled.
                </p>
              )}
              {resetError && <p role="alert" className="mt-2 text-sm text-[#dc2626]">! {resetError}</p>}
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  disabled={resetting}
                  onClick={async () => {
                    setResetting(true)
                    setResetError('')
                    if (!(await onReset())) {
                      setResetting(false)
                      setResetError("Couldn't reset it. Check your internet and try again.")
                    }
                  }}
                >
                  {resetting ? 'Resetting…' : 'Yes, reset'}
                </Button>
                <Button variant="outline" disabled={resetting} onClick={() => (setConfirming(false), setResetError(''))}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap items-center gap-3 md:mt-auto">
              {/* Like the table row: decide while pending; once decided, it can go back to pending. */}
              {reg.status === 'pending' ? (
                <>
                  <Button onClick={() => onSet('verified')}>✓ Verify</Button>
                  <Button variant="outline" onClick={() => onSet('rejected')}>
                    ✕ Reject
                  </Button>
                </>
              ) : (
                <Button variant="outline" onClick={() => onSet('pending')}>
                  ↺ Back to pending
                </Button>
              )}
              {/* Undo a wrong registration (or a wrong call on it): the runner registers afresh. */}
              <Button variant="outline" onClick={() => setConfirming(true)}>
                ↺ Reset registration
              </Button>
              <button type="button" onClick={onClose} className="ml-auto text-sm text-muted underline underline-offset-4">
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

const firstRunOf = (r: AdminRegistrant): FirstRun => (r.ranBefore === null ? 'unknown' : r.ranBefore ? 'returning' : 'first')

// Stat cards across on wide screens, by how many there are (whole class names so Tailwind keeps them).
const STAT_COLS: Record<number, string> = { 3: 'md:grid-cols-3', 4: 'md:grid-cols-4', 5: 'md:grid-cols-5', 6: 'md:grid-cols-6', 7: 'md:grid-cols-4 lg:grid-cols-7', 8: 'md:grid-cols-4 lg:grid-cols-8' }

function RegistrationsTab() {
  const [events, setEvents] = useState<AdminEventOption[] | undefined>(undefined)
  const [eventId, setEventId] = useState<string>('')
  const [rows, setRows] = useState<AdminRegistrant[] | undefined>(undefined)
  const [loadError, setLoadError] = useState('')
  const [filter, setFilter] = useState<'all' | Distance | 'warmup' | Status | 'present' | 'absent'>('all')
  const adminId = useSession()?.uid ?? ''
  const [scanning, setScanning] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [rf, setRf] = useState<RunnerFilter>(NO_FILTER)
  const [q, setQ] = useState('')
  const [viewing, setViewing] = useState<AdminRegistrant | null>(null)
  // True when the popup was opened from a row's Delete button (asks to reset straight away).
  const [askReset, setAskReset] = useState(false)
  const event = events?.find((e) => e.id === eventId)
  // Attendance (scanner, column, stat, filters) is for paid runs only.
  const free = event?.feeInr === 0
  // The warm-up filter and count show for a run that offers one (or still has warm-up sign-ups).
  const hasWarmup = !!event?.warmupKm || (rows ?? []).some((r) => r.warmup)

  useEffect(() => {
    fetchAdminEvents().then((es) => {
      setEvents(es)
      // Default to the next run still to come, else the most recent one.
      const today = new Date().toISOString().slice(0, 10)
      const upcoming = [...es].reverse().find((e) => e.date >= today)
      setEventId((upcoming ?? es[0])?.id ?? '')
    })
  }, [])

  useEffect(() => {
    if (!eventId) return
    let live = true
    setRows(undefined)
    setLoadError('')
    fetchRegistrants(eventId).then((rs) => {
      if (!live) return
      if (rs === null) setLoadError("Couldn't load registrations. Check your internet and try again.")
      setRows(rs ?? [])
    })
    return () => {
      live = false
    }
  }, [eventId])

  const setStatus = async (id: string, status: Status) => {
    const before = rows?.find((r) => r.id === id)?.status
    const apply = (s: Status) => {
      setRows((rs) => rs?.map((r) => (r.id === id ? { ...r, status: s } : r)))
      setViewing((v) => (v && v.id === id ? { ...v, status: s } : v))
    }
    apply(status)
    if (!(await setRegistrationStatus(id, status)) && before) {
      apply(before)
      setLoadError("Couldn't save that change. Check your internet and try again.")
    }
  }
  const all = useMemo(() => rows ?? [], [rows])
  const shown = useMemo(
    () =>
      all.filter(
        (r) =>
          (filter === 'all' ||
            (filter === 'warmup'
              ? r.warmup
              : filter === 'present'
                ? !!r.attendedAt
                : filter === 'absent'
                  ? !r.attendedAt && canCheckIn(r.status)
                  : typeof filter === 'number'
                    ? !r.warmup && r.km === filter
                    : r.status === filter)) &&
          matches(rf, { age: r.age, gender: r.gender, firstRun: firstRunOf(r) }) &&
          (!q || r.name.toLowerCase().includes(q.toLowerCase()) || (/\d/.test(q) && r.phone.includes(q.replace(/\D/g, '')))),
      ),
    [all, filter, rf, q],
  )
  // The distances this run offers (or that someone registered for), longest first: 5 / 3 KM on
  // usual days, 10 / 15 KM on long-run days.
  const offered = DISTANCES.filter((d) => event?.distances.includes(d) || all.some((r) => !r.warmup && r.km === d))
  const counts = {
    registered: all.filter((r) => r.status !== 'rejected').length,
    // A warm-up counts only as a warm-up, even when its km matches one of the distances.
    byKm: Object.fromEntries(offered.map((d) => [d, all.filter((r) => !r.warmup && r.km === d && r.status !== 'rejected').length])) as Record<number, number>,
    warmup: all.filter((r) => r.warmup && r.status !== 'rejected').length,
    pending: all.filter((r) => r.status === 'pending').length,
    // At a paid run: verified runners, and how many of them have been checked in.
    confirmed: all.filter((r) => canCheckIn(r.status)).length,
    present: all.filter((r) => r.attendedAt).length,
  }
  const stats: [string, number | string][] = [
    ['Registered', counts.registered],
    ...offered.map((d): [string, number] => [`${d} KM`, counts.byKm[d]]),
    ...(hasWarmup ? [[`Warm-up${event?.warmupKm ? ` · ${event.warmupKm} KM` : ''}`, counts.warmup] as [string, number]] : []),
    ['Pending payment', counts.pending],
    ...(free ? [] : [['Checked in', `${counts.present} / ${counts.confirmed}`] as [string, string]]),
  ]
  const markPresent = async (id: string, present: boolean) => {
    const before = rows?.find((r) => r.id === id)?.attendedAt ?? null
    const apply = (at: string | null) => setRows((rs) => rs?.map((r) => (r.id === id ? { ...r, attendedAt: at } : r)))
    apply(present ? new Date().toISOString() : null)
    if (!(await setAttendance(id, present, adminId))) {
      apply(before)
      setLoadError("Couldn't save attendance. Check your internet and try again.")
    }
  }

  // What they paid: saved on the registration; the run's current fee for rows from before that.
  const amountOf = (r: AdminRegistrant) => r.amount ?? event?.feeInr ?? null
  const amountLabel = (n: number | null) => (n === null ? '—' : n === 0 ? 'Free' : `₹${n}`)

  function exportCsv() {
    // Screenshot links are signed and stop working after an hour.
    const head = ['Name', 'Age', 'Gender', 'First run with 7AM', 'Phone', 'Emergency', 'Distance', 'Amount (₹)', 'Registered', 'Status', 'Checked in', 'Payment screenshot (1-hour link)']
    const lines = shown.map((r) => [
      r.name,
      r.age ?? '',
      genderLabel(r.gender) ?? '',
      r.ranBefore === null ? '' : r.ranBefore ? 'No' : 'Yes',
      `+91${r.phone}`,
      `+91${r.emergency}`,
      kmLabel(r.km, r.warmup),
      amountOf(r) ?? '',
      formatDateTime(r.at),
      r.status,
      r.attendedAt ? formatDateTime(r.attendedAt) : '',
      r.proof ?? '',
    ])
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `registrations-run-${event?.batch ?? 0}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const filters: { key: typeof filter; label: string }[] = [
    { key: 'all', label: 'All' },
    ...offered.map((d) => ({ key: d, label: `${d} KM` })),
    ...(hasWarmup ? [{ key: 'warmup' as const, label: 'Warm-up' }] : []),
    { key: 'pending', label: 'Pending' },
    { key: 'verified', label: 'Verified' },
    { key: 'rejected', label: 'Rejected' },
    ...(free
      ? []
      : [
          { key: 'present' as const, label: 'Checked in' },
          { key: 'absent' as const, label: 'Not checked in' },
        ]),
  ]

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-4">
        <select
          className="h-12 w-full rounded-lg bg-band px-4 text-sm font-normal outline-none sm:w-auto"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          disabled={!events?.length}
          aria-label="Event"
        >
          {events === undefined && <option value="">Loading runs…</option>}
          {events?.length === 0 && <option value="">No runs posted yet</option>}
          {events?.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title} · {formatLongDate(e.date)}
              {e.status === 'draft' ? ' · draft' : ''}
            </option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search name or phone"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-12 w-full rounded-lg bg-band px-4 text-sm font-normal outline-none focus:ring-2 focus:ring-ink/60 sm:w-64"
        />
        <div className="flex flex-wrap gap-3 sm:ml-auto">
          {/* This run's Registration link, ready for WhatsApp (published runs that aren't over). */}
          {event?.status === 'published' && !runIsOver(event.date, event.startTime) && (
            <>
              {/* Signed-in runners who haven't registered: search and send a personal invite. */}
              <Button variant="outline" onClick={() => setInviting(true)} className="h-12">
                Invite runners
              </Button>
              <Button variant="outline" onClick={() => setSharing(true)} className="h-12">
                Share link
              </Button>
            </>
          )}
          {/* The start-line camera: marks runners present by their race-pass QR. */}
          {event && !free && (
            <Button onClick={() => setScanning(true)} className="h-12">
              Scan attendance
            </Button>
          )}
          <Button variant="outline" onClick={exportCsv} className="h-12">
            Export CSV
          </Button>
        </div>
      </div>

      <div className={cx('mt-8 grid grid-cols-2 gap-3 md:gap-6', STAT_COLS[Math.min(stats.length, 8)])}>
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-xl border border-line p-5">
            <p className="font-display text-[40px] font-semibold leading-none">{n}</p>
            <p className="mt-2 text-xs uppercase tracking-[0.15em] text-faint">{label}</p>
          </div>
        ))}
      </div>

      <div className="mt-8">
        <RunnerFilterBar value={rf} onChange={setRf} />
      </div>

      {/* Wraps on phones: one long row of chips widened the whole page and made phones zoom out. */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <button
            key={String(f.key)}
            type="button"
            onClick={() => setFilter(f.key)}
            className={cx(
              'rounded-full border px-4 py-1.5 text-xs font-normal transition-colors',
              filter === f.key ? 'border-ink bg-ink text-page' : 'border-line text-ink/80 hover:bg-pill',
            )}
          >
            {f.label}
          </button>
        ))}
        {all.length > 0 && (
          <span className="ml-auto text-xs text-faint">
            Showing {shown.length} of {all.length}
          </span>
        )}
      </div>

      <table className="mt-6 w-full text-left text-sm">
        <thead className="sticky top-20 bg-page">
          <tr className="border-b border-ink text-xs uppercase tracking-[0.12em] text-faint">
            {['Runner', 'Age', 'Gender', 'First run', 'Phone', 'Emergency', 'Km', 'Amount', 'Payment', 'Registered', 'Status', ...(free ? [] : ['Attendance'])].map((h) => (
              <th key={h} className="py-3 font-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {shown.map((r) => (
            <tr key={r.id} className="transition-colors hover:bg-band">
              <td className="py-3">
                <span className="flex items-center gap-3">
                  <RunnerAvatar name={r.name} src={r.avatar} />
                  {r.name}
                </span>
              </td>
              <td className="py-3">{r.age ?? '—'}</td>
              <td className="py-3">{genderLabel(r.gender) ?? '—'}</td>
              <td className="py-3">{firstRunLabel[firstRunOf(r)]}</td>
              <td className="py-3">
                <a href={`tel:+91${r.phone}`} className="underline-offset-4 hover:underline">{formatPhone(r.phone)}</a>
              </td>
              <td className="py-3">
                <a href={`tel:+91${r.emergency}`} className="underline-offset-4 hover:underline">{formatPhone(r.emergency)}</a>
              </td>
              <td className="py-3 font-display font-semibold">
                {r.km}
                {r.warmup && <span className="ml-1.5 font-sans text-xs font-normal text-muted">warm-up</span>}
              </td>
              <td className="whitespace-nowrap py-3 font-display font-semibold">{amountLabel(amountOf(r))}</td>
              <td className="py-3">
                <button type="button" onClick={() => (setAskReset(false), setViewing(r))} aria-label={`View payment from ${r.name}`}>
                  {r.proof ? (
                    <img src={r.proof} alt="" className="h-10 w-14 rounded object-cover transition-transform hover:scale-110" />
                  ) : (
                    <span className="flex h-10 w-14 items-center justify-center rounded bg-band text-[10px] text-faint">None</span>
                  )}
                </button>
              </td>
              <td className="py-3 text-muted">{formatDateTime(r.at)}</td>
              <td className="py-3">
                <span className="flex items-center gap-2">
                  <StatusChip status={r.status} />
                  {r.status === 'pending' ? (
                    <>
                      <button type="button" aria-label="Verify" onClick={() => setStatus(r.id, 'verified')} className="h-8 w-8 rounded-full border border-line hover:bg-ink hover:text-page">✓</button>
                      <button type="button" aria-label="Reject" onClick={() => setStatus(r.id, 'rejected')} className="h-8 w-8 rounded-full border border-line hover:bg-ink hover:text-page">✕</button>
                    </>
                  ) : (
                    // Undo a decision: back to pending, where ✓ / ✕ show again. Re-verifying never
                    // re-sends the confirmation email (it's sent once per registration).
                    <button
                      type="button"
                      aria-label={`Move ${r.name} back to pending`}
                      title="Back to pending"
                      onClick={() => setStatus(r.id, 'pending')}
                      className="h-8 w-8 rounded-full border border-line hover:bg-ink hover:text-page"
                    >
                      ↺
                    </button>
                  )}
                  {/* Delete this registration (asks first), so the runner can register again. */}
                  <button
                    type="button"
                    aria-label={`Delete ${r.name}'s registration`}
                    title="Delete registration"
                    onClick={() => (setAskReset(true), setViewing(r))}
                    className="h-8 rounded-full border border-line px-3 text-xs text-muted transition-colors hover:border-[#dc2626] hover:text-[#dc2626]"
                  >
                    Delete
                  </button>
                </span>
              </td>
              {!free && (
                <td className="whitespace-nowrap py-3">
                  {r.attendedAt ? (
                    <span className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs text-page">
                        ✓ {new Date(r.attendedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                      </span>
                      <button
                        type="button"
                        onClick={() => markPresent(r.id, false)}
                        aria-label={`Undo ${r.name}'s check-in`}
                        className="text-xs text-muted underline-offset-4 hover:text-ink hover:underline"
                      >
                        Undo
                      </button>
                    </span>
                  ) : canCheckIn(r.status) ? (
                    // By hand, for a runner whose phone died or who forgot the QR.
                    <button
                      type="button"
                      onClick={() => markPresent(r.id, true)}
                      className="h-8 rounded-full border border-line px-3 text-xs transition-colors hover:bg-ink hover:text-page"
                    >
                      Mark present
                    </button>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {loadError && <div className="mt-6"><FormBanner>{loadError}</FormBanner></div>}
      {rows === undefined && eventId && <p className="py-10 text-center text-sm text-muted">Loading registrations…</p>}
      {events?.length === 0 && <p className="py-10 text-center text-sm text-muted">Post a run on the Event tab first.</p>}
      {rows !== undefined && all.length === 0 && !loadError && <p className="py-10 text-center text-sm text-muted">No one has registered for this run yet.</p>}
      {all.length > 0 && shown.length === 0 && <p className="py-10 text-center text-sm text-muted">No registrations match.</p>}
      {sharing && event && <ShareRunDialog run={event} onClose={() => setSharing(false)} />}
      {inviting && event && (
        <InviteRunnersDialog
          eventId={event.id}
          title={event.title}
          registeredUserIds={new Set(all.map((r) => r.userId))}
          onClose={() => setInviting(false)}
        />
      )}
      {scanning && event && !free && (
        <AttendanceScanner
          eventId={event.id}
          title={event.title}
          adminId={adminId}
          checkedIn={counts.present}
          confirmed={counts.confirmed}
          onCheckedIn={(id, at) => setRows((rs) => rs?.map((r) => (r.id === id ? { ...r, attendedAt: at } : r)))}
          onClose={() => setScanning(false)}
        />
      )}
      {viewing && (
        <ProofViewer
          key={`${viewing.id}-${askReset}`}
          startConfirming={askReset}
          reg={viewing}
          feeInr={event?.feeInr ?? 0}
          runOver={!!event && runIsOver(event.date, event.startTime)}
          onClose={() => setViewing(null)}
          onSet={(s) => setStatus(viewing.id, s)}
          onReset={async () => {
            const id = viewing.id
            if (!(await resetRegistration(id))) return false
            setRows((rs) => rs?.filter((r) => r.id !== id))
            setViewing(null)
            return true
          }}
        />
      )}
    </Card>
  )
}

export default function AdminEvents() {
  const [params] = useSearchParams()
  const tab = params.get('tab') === 'registrations' ? 'registrations' : 'event'
  return (
    <>
      <AdminNav />
      <main>
        <PageHeaderBand
          eyebrow="Admin · 7AM Run Club"
          title={tab === 'event' ? 'Event & Registrations' : 'Registrations'}
          description={
            tab === 'event'
              ? 'Publish runs, set how many can register and send invite links.'
              : 'Check payment screenshots and verify runners.'
          }
        />
        <section className="bg-band pb-28">
          <div className="container-site">{tab === 'event' ? <EventTab /> : <RegistrationsTab />}</div>
        </section>
      </main>
      <Footer />
    </>
  )
}
