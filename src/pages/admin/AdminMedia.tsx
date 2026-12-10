import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { CROPS, CropDialog } from '../../components/CropDialog'
import { AdminNav, Footer } from '../../components/SiteChrome'
import { FormBanner, TextField } from '../../components/forms'
import { Button, PageHeaderBand, cx } from '../../components/ui'
import { DISTANCES, formatLongDate, inOrder, type Distance } from '../../data/site'
import {
  SLOTS,
  addSitePhoto,
  deletePreviousEvent,
  deleteSitePhoto,
  fetchPreviousEvents,
  fetchSlot,
  savePreviousEvent,
  updateSitePhoto,
  type PreviousEvent,
  type SitePhoto,
  type Slot,
} from '../../lib/content'

type Section = Slot | 'previous'

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'hero', label: 'Home hero' },
  { key: 'hero_mobile', label: 'Home hero (phones)' },
  { key: 'home_carousel', label: 'Home carousel' },
  { key: 'previous', label: 'Previous events' },
  { key: 'gallery_carousel', label: 'Gallery carousel' },
  { key: 'gallery', label: 'Gallery' },
  { key: 'login', label: 'Login slides' },
]

// Preview shape per place, matching how the site crops each one.
const PREVIEW: Record<Slot, string> = {
  hero: 'aspect-video',
  hero_mobile: 'aspect-[9/16]', // a phone screen
  home_carousel: 'aspect-video',
  gallery_carousel: 'aspect-[21/9]',
  gallery: 'aspect-[4/3]',
  login: 'aspect-[4/5]',
}

// Crop shape for Replace, the same as the preview above (saved at up to 2000px, like uploads).
const CROP_ASPECT: Record<Slot, number> = {
  hero: 16 / 9,
  hero_mobile: 9 / 16,
  home_carousel: 16 / 9,
  gallery_carousel: 21 / 9,
  gallery: 4 / 3,
  login: 4 / 5,
}

// Which part of a photo stays in view when it's cropped. A wide photo in a wide frame is
// trimmed top/bottom (pick up–down); a tall photo on a phone is trimmed left/right (pick
// across). Stored as one CSS object-position, "<across> <up-down>", e.g. "left 30%".
const FOCUS_X = [
  { label: 'Left', value: 'left' },
  { label: 'Centre', value: 'center' },
  { label: 'Right', value: 'right' },
]
const FOCUS_Y = [
  { label: 'Top', value: 'top' },
  { label: 'Upper', value: '30%' },
  { label: 'Middle', value: 'center' },
  { label: 'Lower', value: '70%' },
  { label: 'Bottom', value: 'bottom' },
]
/** "center" → {center, center}; "center top" → {center, top}; "left 30%" → {left, 30%}. */
function splitFocus(position: string) {
  const [x = 'center', y = 'center'] = position.trim().split(/\s+/)
  return { x, y }
}
/** Back to one value; plain "center" when both are centred, as photos are stored by default. */
const joinFocus = (x: string, y: string) => (x === 'center' && y === 'center' ? 'center' : `${x} ${y}`)

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const NOT_MIGRATED = "Media isn't connected to the database yet. Run the site_content migration in Supabase, then reload."

const errorText = (err: unknown) => {
  const msg = (err as { message?: string })?.message ?? ''
  if (/read image|decode|source image/i.test(msg)) return "Couldn't read that image. Use a JPG, PNG or WebP."
  if (/row-level security|permission/i.test(msg)) return 'Only admins can change media. Sign in with an admin account.'
  return `Something went wrong: ${msg || 'check your internet and try again.'}`
}

function ConfirmDelete({ src, what, onYes, onNo }: { src: string; what: string; onYes: () => void; onNo: () => void }) {
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Delete this ${what}?`} className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-night/70 p-4 md:items-center" onClick={onNo}>
      <div className="my-auto w-full max-w-[420px] rounded-2xl bg-page p-6 md:p-8" onClick={(e) => e.stopPropagation()}>
        <img src={src} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
        <h3 className="mt-5 text-2xl font-light">Delete this {what}?</h3>
        <p className="mt-2 text-sm text-muted">It disappears from the site straight away. This can't be undone.</p>
        <div className="mt-6 flex gap-3">
          <Button onClick={onYes}>Delete</Button>
          <Button variant="outline" onClick={onNo}>
            Cancel
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Panel({ title, where, action, children }: { title: string; where: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-page p-5 md:p-10">
      <div className="flex flex-col items-start gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
        <div>
          <h2 className="text-[26px] font-light leading-tight md:text-[32px]">{title}</h2>
          <p className="mt-1 text-sm text-muted">{where}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// One place on the site (hero, carousels, gallery, login)

function PhotoCard({
  photo,
  slot,
  first,
  last,
  onMove,
  onSaved,
  onDelete,
}: {
  photo: SitePhoto
  slot: Slot
  first: boolean
  last: boolean
  onMove: (dir: -1 | 1) => void
  onSaved: (p: SitePhoto) => void
  onDelete: () => void
}) {
  const [caption, setCaption] = useState(photo.caption)
  const [alt, setAlt] = useState(photo.alt)
  const [position, setPosition] = useState(photo.position ?? 'center')
  const [fit, setFit] = useState(photo.fit ?? 'cover')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const replace = useRef<HTMLInputElement>(null)
  // The picked replacement, while the crop window is open.
  const [cropping, setCropping] = useState<File | null>(null)
  const dirty = caption !== photo.caption || alt !== photo.alt || position !== (photo.position ?? 'center') || fit !== (photo.fit ?? 'cover')
  const carousel = slot === 'home_carousel' || slot === 'gallery_carousel'

  /** `framed`: the new file was cropped to this spot's exact shape, so it fills the frame centred. */
  async function save(file?: File, framed = false) {
    setBusy(true)
    setNote('')
    const place = framed ? { position: 'center', fit: 'cover' as const } : { position, fit }
    if (framed) {
      setPosition(place.position)
      setFit(place.fit)
    }
    try {
      onSaved(await updateSitePhoto(photo, { caption: caption.trim(), alt: alt.trim(), ...place, file }))
      setNote('✓ Saved')
    } catch (err) {
      setNote(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-line p-4">
      <div className={cx('relative overflow-hidden rounded-lg bg-band', PREVIEW[slot])}>
        <img
          src={photo.src}
          alt={photo.alt}
          style={{ objectPosition: position }}
          className={cx('h-full w-full', fit === 'contain' ? 'object-contain' : 'object-cover')}
        />
      </div>
      <div className="mt-4 space-y-3">
        {slot !== 'hero' && slot !== 'hero_mobile' && (
          <input
            aria-label="Caption"
            placeholder={slot === 'gallery_carousel' ? 'Caption, e.g. Kudla Run · World Heart Day' : 'Caption shown under the photo'}
            maxLength={80}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="h-11 w-full rounded-lg bg-band px-4 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/60"
          />
        )}
        <input
          aria-label="Description for screen readers"
          placeholder="Description (for screen readers)"
          maxLength={200}
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          className="h-11 w-full rounded-lg bg-band px-4 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/60"
        />
        {(
          [
            ['Keep side', FOCUS_X, 'x'],
            ['Keep height', FOCUS_Y, 'y'],
          ] as const
        ).map(([title, options, axis]) => {
          const focus = splitFocus(position)
          return (
            <div key={axis} className="flex flex-wrap items-center gap-2 text-xs">
              <span className="w-[74px] shrink-0 text-faint">{title}</span>
              {options.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={focus[axis] === f.value}
                  onClick={() => setPosition(axis === 'x' ? joinFocus(f.value, focus.y) : joinFocus(focus.x, f.value))}
                  className={cx(
                    'rounded-full border px-3 py-1 transition-colors',
                    focus[axis] === f.value ? 'border-ink bg-ink text-page' : 'border-line hover:bg-pill',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )
        })}
        {carousel && (
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={fit === 'contain'}
              onChange={(e) => setFit(e.target.checked ? 'contain' : 'cover')}
              className="h-4 w-4 accent-ink"
            />
            Show the whole photo (for tall photos)
          </label>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="button" disabled={!dirty || busy} onClick={() => save()} className="h-10 px-5 text-sm">
          {busy ? 'Saving…' : 'Save'}
        </Button>
        <button
          type="button"
          disabled={busy}
          onClick={() => replace.current?.click()}
          className="h-10 rounded-lg border border-line px-3 text-sm hover:bg-pill disabled:opacity-40"
        >
          Replace
        </button>
        <input
          ref={replace}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setCropping(f)
          }}
        />
        {/* Crop to this spot's shape first; "Use without cropping" keeps the whole photo. */}
        {cropping && (
          <CropDialog
            file={cropping}
            spec={{ aspect: CROP_ASPECT[slot], maxSize: 2000, type: 'image/jpeg' }}
            title="Replace photo"
            onDone={(cropped) => {
              setCropping(null)
              if (cropped) save(cropped, true)
            }}
            onSkip={() => {
              const original = cropping
              setCropping(null)
              save(original)
            }}
            // e.g. HEIC outside Safari: the browser can't draw it to crop, so upload it as it is.
            onUnreadable={() => {
              const original = cropping
              setCropping(null)
              save(original)
            }}
          />
        )}
        <div className="ml-auto flex gap-1">
          <button type="button" disabled={first || busy} onClick={() => onMove(-1)} aria-label="Move earlier" className="h-10 w-10 rounded-lg border border-line hover:bg-pill disabled:opacity-30">
            ↑
          </button>
          <button type="button" disabled={last || busy} onClick={() => onMove(1)} aria-label="Move later" className="h-10 w-10 rounded-lg border border-line hover:bg-pill disabled:opacity-30">
            ↓
          </button>
          <button type="button" disabled={busy} onClick={onDelete} aria-label="Delete photo" className="h-10 w-10 rounded-lg border border-line hover:bg-ink hover:text-page disabled:opacity-30">
            ✕
          </button>
        </div>
      </div>
      {note && <p className={cx('mt-2 text-xs', note.startsWith('✓') ? 'text-muted' : 'font-medium text-[#dc2626]')}>{note}</p>}
    </div>
  )
}

function SlotManager({ slot }: { slot: Slot }) {
  const meta = SLOTS.find((s) => s.key === slot)!
  const [photos, setPhotos] = useState<SitePhoto[] | undefined>(undefined)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [confirm, setConfirm] = useState<SitePhoto | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    setPhotos(undefined)
    setError('')
    fetchSlot(slot).then((rows) => {
      if (!live) return
      if (rows === null) setError(NOT_MIGRATED)
      setPhotos(rows ?? [])
    })
    return () => {
      live = false
    }
  }, [slot])

  // Picked photos waiting for the crop window, shown one at a time (first in the list).
  const [toCrop, setToCrop] = useState<File[]>([])
  const cropTotal = useRef(0)
  // Uploads run one after another in the order the photos were decided, so their order holds.
  const uploads = useRef(Promise.resolve())
  const sortNext = useRef(0)
  const pending = useRef(0)

  function add(files: File[]) {
    const ok = files.filter((f) => IMAGE_TYPES.includes(f.type))
    if (ok.length < files.length) setError('Some files were skipped: use JPG, PNG or WebP.')
    else setError('')
    sortNext.current = Math.max(sortNext.current, 0, ...(photos ?? []).map((p) => p.sort))
    cropTotal.current = ok.length
    setToCrop(ok)
  }

  /** Called for the photo in the crop window: upload it (cropped or whole), or null to leave it out. */
  function decide(file: File | null) {
    setToCrop((q) => q.slice(1))
    if (!file) return
    pending.current += 1
    setProgress(`Uploading ${pending.current}…`)
    uploads.current = uploads.current.then(async () => {
      sortNext.current += 10
      try {
        const added = await addSitePhoto(slot, file, sortNext.current, { caption: '', alt: '' })
        setPhotos((ps) => [...(ps ?? []), added])
      } catch (err) {
        setError(errorText(err))
      } finally {
        pending.current -= 1
        setProgress(pending.current ? `Uploading ${pending.current}…` : '')
      }
    })
  }

  async function move(index: number, dir: -1 | 1) {
    if (!photos) return
    const a = photos[index]
    const b = photos[index + dir]
    // Give every photo a distinct position first, then swap the two.
    const sorts = photos.map((_, i) => (i + 1) * 10)
    const list = [...photos]
    list[index] = b
    list[index + dir] = a
    setPhotos(list.map((p, i) => ({ ...p, sort: sorts[i] })))
    try {
      await Promise.all(list.map((p, i) => (p.sort === sorts[i] ? null : updateSitePhoto(p, { sort: sorts[i] }))))
    } catch (err) {
      setError(errorText(err))
      setPhotos(photos)
    }
  }

  return (
    <Panel
      title={meta.label}
      where={meta.where}
      action={
        <>
          <Button disabled={!!progress || error === NOT_MIGRATED} onClick={() => input.current?.click()} className="shrink-0 whitespace-nowrap">
            {progress || '+ Add photos'}
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            accept={IMAGE_TYPES.join(',')}
            className="sr-only"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              if (files.length) add(files)
            }}
          />
          {/* Each picked photo in turn: crop to this spot's shape, use it whole, or leave it out (Cancel). */}
          {toCrop[0] && (
            <CropDialog
              key={`${toCrop[0].name}-${toCrop.length}`}
              file={toCrop[0]}
              spec={{ aspect: CROP_ASPECT[slot], maxSize: 2000, type: 'image/jpeg' }}
              title={cropTotal.current > 1 ? `Add photo ${cropTotal.current - toCrop.length + 1} of ${cropTotal.current}` : 'Add photo'}
              onDone={(cropped) => decide(cropped)}
              onSkip={() => decide(toCrop[0])}
              // e.g. HEIC outside Safari: the browser can't draw it to crop, so it's added as it is.
              onUnreadable={() => decide(toCrop[0])}
            />
          )}
        </>
      }
    >
      {error && (
        <div className="mt-6">
          <FormBanner>{error}</FormBanner>
        </div>
      )}
      {photos === undefined ? (
        <p className="py-10 text-center text-sm text-muted">Loading photos…</p>
      ) : photos.length === 0 ? (
        error !== NOT_MIGRATED && (
          <p className="py-10 text-center text-sm text-muted">
            {slot === 'hero_mobile'
              ? 'No phone photos yet, so phones show the Home hero photos. Add a tall photo to use it on phones.'
              : 'No photos here yet. This part of the site is hidden until you add some.'}
          </p>
        )
      ) : (
        <>
          <p className="mt-6 text-xs text-faint">
            {photos.length} photo{photos.length === 1 ? '' : 's'} · shown in this order · edit a caption or focus, then Save
          </p>
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((p, i) => (
              <PhotoCard
                key={p.id}
                photo={p}
                slot={slot}
                first={i === 0}
                last={i === photos.length - 1}
                onMove={(dir) => move(i, dir)}
                onSaved={(saved) => setPhotos((ps) => ps?.map((x) => (x.id === saved.id ? saved : x)))}
                onDelete={() => setConfirm(p)}
              />
            ))}
          </div>
        </>
      )}
      {confirm && (
        <ConfirmDelete
          src={confirm.src}
          what="photo"
          onNo={() => setConfirm(null)}
          onYes={async () => {
            const target = confirm
            setConfirm(null)
            try {
              await deleteSitePhoto(target)
              setPhotos((ps) => ps?.filter((x) => x.id !== target.id))
            } catch (err) {
              setError(errorText(err))
            }
          }}
        />
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------------------
// Previous events (Home → "Previous Events")

const blankForm = (batch: number) => ({ batch: String(batch), title: '', date: '', dist: [5, 3] as Distance[], runners: '' })

function EventEditor({
  existing,
  nextBatch,
  onSaved,
  onCancel,
}: {
  existing: PreviousEvent | null
  nextBatch: number
  onSaved: (e: PreviousEvent) => void
  onCancel: () => void
}) {
  const [f, setF] = useState(() =>
    existing
      ? {
          batch: String(existing.batch),
          title: existing.title,
          date: existing.date,
          dist: inOrder(existing.distances),
          runners: String(existing.runners),
        }
      : blankForm(nextBatch),
  )
  const [cover, setCover] = useState<{ url: string; file?: File } | null>(existing ? { url: existing.cover } : null)
  const [cropping, setCropping] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)

  async function save() {
    const batch = Number(f.batch)
    const runners = Number(f.runners || 0)
    if (!f.title.trim() || !f.date || !(batch > 0) || !f.dist.length || !(runners >= 0) || !cover) {
      return setError('Fill in run number, title, date, at least one distance and a cover photo.')
    }
    setBusy(true)
    setError('')
    try {
      const distances = inOrder(f.dist)
      onSaved(await savePreviousEvent(existing, { batch, title: f.title, date: f.date, distances, runners }, cover.file ?? null))
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <div className="mt-6 grid grid-cols-12 gap-6 rounded-xl border border-ink p-4 md:p-6">
      <div className="col-span-12 md:col-span-4">
        <button
          type="button"
          onClick={() => file.current?.click()}
          className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-faint bg-band text-sm text-faint hover:border-ink"
        >
          {cover ? <img src={cover.url} alt="" className="h-full w-full object-cover" /> : '↑ Cover photo'}
        </button>
        <input
          ref={file}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (!picked) return
            if (!IMAGE_TYPES.includes(picked.type)) return setError('Use a JPG, PNG or WebP cover photo.')
            setCropping(picked)
          }}
        />
        {cropping && (
          <CropDialog
            file={cropping}
            spec={CROPS.cover}
            title="Event cover"
            onDone={(cropped) => {
              setCropping(null)
              if (cropped) setCover({ url: URL.createObjectURL(cropped), file: cropped })
            }}
            onUnreadable={() => {
              setCropping(null)
              setError("Couldn't read that image. Use a JPG, PNG or WebP.")
            }}
          />
        )}
      </div>
      <div className="col-span-12 grid grid-cols-6 gap-4 md:col-span-8">
        <TextField className="col-span-2 md:col-span-1" label="Run no." inputMode="numeric" value={f.batch} onChange={(e) => setF({ ...f, batch: e.target.value.replace(/\D/g, '') })} />
        <TextField className="col-span-4 md:col-span-5" label="Title" maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <TextField className="col-span-3 md:col-span-2" label="Date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <TextField className="col-span-3 md:col-span-2" label="Runners" inputMode="numeric" value={f.runners} onChange={(e) => setF({ ...f, runners: e.target.value.replace(/\D/g, '') })} />
        <div className="col-span-6 md:col-span-2">
          <p className="mb-2 text-sm">Distances</p>
          {/* 15 / 10 KM for long-run days, 5 / 3 KM otherwise; wraps when the column is narrow. */}
          <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2">
            {DISTANCES.map((d) => (
              <label key={d} className="flex cursor-pointer items-center gap-2 text-sm">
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
        </div>
        <div className="col-span-6 flex flex-wrap items-center gap-3">
          <Button onClick={save} disabled={busy}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Add event'}
          </Button>
          <Button variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          {error && <p className="text-sm font-medium text-[#dc2626]">{error}</p>}
        </div>
      </div>
    </div>
  )
}

function PreviousEventsManager() {
  const [events, setEvents] = useState<PreviousEvent[] | undefined>(undefined)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<PreviousEvent | 'new' | null>(null)
  const [confirm, setConfirm] = useState<PreviousEvent | null>(null)

  useEffect(() => {
    fetchPreviousEvents().then((rows) => {
      if (rows === null) setError(NOT_MIGRATED)
      setEvents(rows ?? [])
    })
  }, [])

  const sorted = (list: PreviousEvent[]) => [...list].sort((a, b) => b.date.localeCompare(a.date))
  const nextBatch = Math.max(0, ...(events ?? []).map((e) => e.batch)) + 1

  return (
    <Panel
      title="Previous events"
      where='The "Previous Events" cards on Home, newest first'
      action={
        <Button disabled={editing !== null || error === NOT_MIGRATED} onClick={() => setEditing('new')}>
          + Add previous event
        </Button>
      }
    >
      {error && (
        <div className="mt-6">
          <FormBanner>{error}</FormBanner>
        </div>
      )}
      {editing === 'new' && (
        <EventEditor
          existing={null}
          nextBatch={nextBatch}
          onCancel={() => setEditing(null)}
          onSaved={(e) => {
            setEvents((es) => sorted([...(es ?? []), e]))
            setEditing(null)
          }}
        />
      )}
      {events === undefined ? (
        <p className="py-10 text-center text-sm text-muted">Loading events…</p>
      ) : events.length === 0 ? (
        error !== NOT_MIGRATED && <p className="py-10 text-center text-sm text-muted">No previous events. The section is hidden on Home until you add one.</p>
      ) : (
        <div className="mt-6 divide-y divide-line">
          {events.map((e) =>
            editing !== 'new' && editing?.id === e.id ? (
              <EventEditor
                key={e.id}
                existing={e}
                nextBatch={nextBatch}
                onCancel={() => setEditing(null)}
                onSaved={(saved) => {
                  setEvents((es) => sorted((es ?? []).map((x) => (x.id === saved.id ? saved : x))))
                  setEditing(null)
                }}
              />
            ) : (
              <div key={e.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                <img src={e.cover} alt="" className="aspect-[4/3] w-28 rounded-lg object-cover" />
                <span className="w-20 whitespace-nowrap font-display text-lg font-semibold text-numeral">Run {e.batch}</span>
                <div className="flex-1">
                  <p className="text-[17px]">{e.title}</p>
                  <p className="mt-1 text-sm text-muted">
                    {formatLongDate(e.date)} · {e.distances.map((d) => `${d} KM`).join(' · ')} · {e.runners} runners
                  </p>
                </div>
                <button type="button" disabled={editing !== null} onClick={() => setEditing(e)} className="text-sm underline-offset-4 hover:underline disabled:opacity-40">
                  Edit
                </button>
                <button type="button" disabled={editing !== null} onClick={() => setConfirm(e)} className="text-sm text-muted underline-offset-4 hover:underline disabled:opacity-40">
                  Delete
                </button>
              </div>
            ),
          )}
        </div>
      )}
      {confirm && (
        <ConfirmDelete
          src={confirm.cover}
          what="event"
          onNo={() => setConfirm(null)}
          onYes={async () => {
            const target = confirm
            setConfirm(null)
            try {
              await deletePreviousEvent(target)
              setEvents((es) => es?.filter((x) => x.id !== target.id))
            } catch (err) {
              setError(errorText(err))
            }
          }}
        />
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------------------

export default function AdminMedia() {
  const [params, setParams] = useSearchParams()
  const section = (SECTIONS.find((s) => s.key === params.get('section'))?.key ?? 'hero') as Section
  return (
    <>
      <AdminNav />
      <main>
        <PageHeaderBand
          eyebrow="Admin · 7AM Run Club"
          title="Media"
          description="Every photo on Home, Gallery and Login: add, replace, reorder, caption or delete. Changes go live straight away."
        />
        <section className="bg-band pb-28">
          <div className="container-site space-y-6">
            <div className="flex flex-wrap gap-2">
              {SECTIONS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setParams({ section: s.key }, { replace: true })}
                  className={cx(
                    'rounded-full border px-5 py-2 text-sm transition-colors',
                    section === s.key ? 'border-ink bg-ink text-page' : 'border-line bg-page text-ink/80 hover:bg-pill',
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
            {section === 'previous' ? <PreviousEventsManager /> : <SlotManager key={section} slot={section} />}
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
