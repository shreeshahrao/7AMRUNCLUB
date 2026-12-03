import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AdminNav, Footer } from '../../components/SiteChrome'
import { FormBanner, TextField } from '../../components/forms'
import { Button, PageHeaderBand, cx } from '../../components/ui'
import {
  batchLabel,
  formatDateTime,
  formatLongDate,
  formatPhone,
  nextEvent,
  payment,
  previousEvents,
  type Status,
} from '../../data/site'
import {
  fetchAdminEvents,
  fetchRegistrants,
  setRegistrationStatus,
  type AdminEventOption,
  type AdminRegistrant,
} from '../../lib/registrations'
import { supabase } from '../../lib/supabase'
import { StatusChip } from '../Profile'

const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx('rounded-2xl bg-page p-10', className)}>{children}</div>
)

function ImagePicker({
  label,
  value,
  onChange,
  square,
}: {
  label: string
  value: string | null
  onChange: (url: string, file: File) => void
  square?: boolean
}) {
  return (
    <label className="block cursor-pointer">
      <span className="mb-2 block text-sm font-normal">{label}</span>
      <span
        className={cx(
          'flex items-center justify-center overflow-hidden rounded-lg border border-dashed border-faint bg-band text-sm text-faint transition-colors hover:border-ink',
          square ? 'h-40 w-40' : 'aspect-[4/3] w-full',
        )}
      >
        {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : '↑ Upload image'}
      </span>
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onChange(URL.createObjectURL(f), f)
        }}
      />
    </label>
  )
}

/** Uploads an event image to the public-media bucket and returns its storage path. */
async function uploadEventImage(file: File, kind: 'cover' | 'qr') {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `events/${kind}-${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('public-media').upload(path, file, { contentType: file.type })
  if (error) throw error
  return path
}

function EventTab() {
  // Starts empty: nothing appears on the site until the admin publishes a run here.
  const [f, setF] = useState({
    title: '',
    date: '',
    time: '07:00',
    place: '',
    map: '',
    five: true,
    three: true,
    fee: '',
    details: '',
    upi: payment.upiId,
    max: '',
    open: true,
  })
  const [cover, setCover] = useState<{ url: string; file: File } | null>(null)
  // Up to three highlights for the Home card; rows left blank are not shown.
  const [highlights, setHighlights] = useState(() => [0, 1, 2].map(() => ({ title: '', detail: '' })))
  const setHighlight = (i: number, key: 'title' | 'detail', value: string) =>
    setHighlights((h) => h.map((row, j) => (j === i ? { ...row, [key]: value } : row)))
  const [qr, setQr] = useState<{ url: string; file: File } | null>(null)
  // Set after the first save, so saving again updates the same run instead of adding another.
  const [eventId, setEventId] = useState<string | null>(null)
  const [paths, setPaths] = useState<{ cover?: string; qr?: string }>({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const feeOk = /^\d{1,6}$/.test(f.fee)
  const maxOk = !f.max || /^[1-9]\d{0,4}$/.test(f.max)
  // A draft still needs what the database requires; publishing also needs a distance and a cover.
  const draftErrs = !f.title.trim() || !f.date || !f.place.trim() || !feeOk || !maxOk
  const publishErrs = draftErrs || (!f.five && !f.three) || !cover

  async function publish(e: FormEvent, mode: 'publish' | 'draft') {
    e.preventDefault()
    setSaved('')
    if (mode === 'publish' ? publishErrs : draftErrs) {
      return setError(
        mode === 'publish'
          ? 'Fill in title, date, meeting point, fee, at least one distance and a cover image.'
          : 'A draft needs at least a title, date, meeting point and fee.',
      )
    }
    setError('')
    setBusy(true)
    try {
      // Upload only images that changed since the last save.
      const coverPath = cover && !paths.cover ? await uploadEventImage(cover.file, 'cover') : paths.cover
      const qrPath = qr && !paths.qr ? await uploadEventImage(qr.file, 'qr') : paths.qr
      setPaths({ cover: coverPath, qr: qrPath })
      const row = {
        title: f.title.trim(),
        details: f.details.trim(),
        event_date: f.date,
        start_time: f.time || '07:00',
        meeting_point: f.place.trim(),
        map_url: f.map.trim() || null,
        distances: [...(f.five ? [5] : []), ...(f.three ? [3] : [])],
        fee_inr: Number(f.fee),
        upi_id: f.upi.trim() || null,
        cover_path: coverPath ?? null,
        qr_path: qrPath ?? null,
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
      setEventId(data.id)
      setSaved(mode === 'publish' ? 'Event published — it now shows on Home' : 'Draft saved (not shown on Home)')
    } catch (err) {
      console.error(err)
      const msg = (err as { message?: string }).message ?? ''
      setError(
        /highlights/.test(msg)
          ? "The database isn't ready for highlights yet. Run the event_highlights migration in Supabase, then try again."
          : /row-level security|permission/i.test(msg)
            ? 'Only admins can save events. Sign in with an admin account.'
            : "Couldn't save the event. Check your internet and try again.",
      )
    } finally {
      setBusy(false)
    }
  }

  const events = [{ ...nextEvent, state: 'Upcoming' }, ...previousEvents.map((e) => ({ ...e, state: 'Past' }))]
  return (
    <>
      <Card>
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="eyebrow">Batch number · automatic</p>
            <h2 className="mt-3 text-[48px] font-light leading-none tracking-[-0.025em]">Next event</h2>
          </div>
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            Registrations open
            <input type="checkbox" checked={f.open} onChange={(e) => setF({ ...f, open: e.target.checked })} className="peer sr-only" />
            <span className="relative h-6 w-11 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-page after:transition-transform peer-checked:bg-ink peer-checked:after:translate-x-5" />
          </label>
        </div>
        <form noValidate onSubmit={(e) => publish(e, 'publish')} className="grid grid-cols-12 gap-x-6 gap-y-5">
          <div className="col-span-7 space-y-5">
            <TextField label="Event title" value={f.title} onChange={set('title')} maxLength={80} />
            <div className="grid grid-cols-2 gap-4">
              <TextField label="Date" type="date" value={f.date} onChange={set('date')} />
              <TextField label="Start time" type="time" value={f.time} onChange={set('time')} />
            </div>
            <TextField label="Meeting point" value={f.place} onChange={set('place')} />
            <TextField label="Map link (optional)" type="url" placeholder="https://maps.google.com/…" value={f.map} onChange={set('map')} />
            <div className="grid grid-cols-3 gap-4">
              {(['five', 'three'] as const).map((k) => (
                <label key={k} className="flex h-14 cursor-pointer items-center gap-3 rounded-lg bg-band px-5 text-[15px]">
                  <input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} className="h-4 w-4 accent-[#2b2b2b]" />
                  {k === 'five' ? '5 KM' : '3 KM'}
                </label>
              ))}
              <TextField label="" aria-label="Fee in rupees" inputMode="numeric" placeholder="Fee ₹" value={f.fee} onChange={set('fee')} className="[&>label]:hidden" />
            </div>
            <div>
              <label className="mb-2 block text-sm font-normal" htmlFor="details">
                Run details
              </label>
              <textarea
                id="details"
                rows={4}
                maxLength={1000}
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
          <div className="col-span-5 space-y-5">
            <ImagePicker
              label="Cover image"
              value={cover?.url ?? null}
              onChange={(url, file) => {
                setCover({ url, file })
                setPaths((p) => ({ ...p, cover: undefined }))
              }}
            />
            <div className="flex gap-5">
              <ImagePicker
                label="Payment QR code"
                value={qr?.url ?? null}
                onChange={(url, file) => {
                  setQr({ url, file })
                  setPaths((p) => ({ ...p, qr: undefined }))
                }}
                square
              />
              <div className="flex-1 space-y-5">
                <TextField label="UPI ID (optional)" value={f.upi} onChange={set('upi')} />
                <TextField label="Max runners (optional)" inputMode="numeric" value={f.max} onChange={set('max')} />
              </div>
            </div>
          </div>
          <div className="col-span-12 flex items-center gap-3 border-t border-line pt-6">
            <Button type="submit" arrow={!busy} disabled={busy}>
              {busy ? 'Saving…' : 'Publish event'}
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={(e) => publish(e, 'draft')}>
              Save draft
            </Button>
            {saved && <p className="ml-3 animate-rise text-sm">✓ {saved}</p>}
          </div>
          {error && (
            <div className="col-span-12">
              <FormBanner>{error}</FormBanner>
            </div>
          )}
        </form>
      </Card>

      <Card className="mt-6">
        <p className="eyebrow">All events</p>
        <table className="mt-4 w-full text-left text-sm">
          <tbody className="divide-y divide-line">
            {events.map((e) => (
              <tr key={e.batch}>
                <td className="w-16 py-4 font-display text-2xl font-semibold text-numeral">{batchLabel(e.batch)}</td>
                <td className="py-4">{e.title}</td>
                <td className="py-4 text-muted">{formatLongDate(e.date)}</td>
                <td className="py-4 text-muted">{e.distances.map((d) => `${d} KM`).join(' · ')}</td>
                <td className="py-4 text-muted">{e.state}</td>
                <td className="py-4 text-right">
                  <button type="button" className="mr-5 underline-offset-4 hover:underline">Edit</button>
                  <button type="button" className="underline-offset-4 hover:underline">Duplicate</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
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

function ProofViewer({ reg, feeInr, onClose, onSet }: { reg: AdminRegistrant; feeInr: number; onClose: () => void; onSet: (s: Status) => void }) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/80 p-8" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-4xl gap-8 rounded-2xl bg-page p-8" onClick={(e) => e.stopPropagation()}>
        {reg.proof ? (
          <img src={reg.proof} alt={`Payment screenshot from ${reg.name}`} className="max-h-[70vh] w-1/2 rounded-lg bg-band object-contain" />
        ) : (
          <div className="flex min-h-[320px] w-1/2 items-center justify-center rounded-lg bg-band text-sm text-faint">No screenshot</div>
        )}
        <div className="flex flex-1 flex-col">
          <p className="eyebrow">Payment proof</p>
          <div className="mt-3 flex items-center gap-4">
            <RunnerAvatar name={reg.name} src={reg.avatar} size={56} />
            <h3 className="text-[30px] font-light">{reg.name}</h3>
          </div>
          <p className="mt-2 text-sm text-muted">
            {reg.km} KM · fee due <span className="font-display font-semibold text-ink">₹{feeInr}</span>
          </p>
          <div className="mt-4">
            <StatusChip status={reg.status} />
          </div>
          <div className="mt-auto flex gap-3">
            <Button onClick={() => onSet('verified')}>✓ Verify</Button>
            <Button variant="outline" onClick={() => onSet('rejected')}>
              ✕ Reject
            </Button>
            <button type="button" onClick={onClose} className="ml-auto text-sm text-muted underline underline-offset-4">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function RegistrationsTab() {
  const [events, setEvents] = useState<AdminEventOption[] | undefined>(undefined)
  const [eventId, setEventId] = useState<string>('')
  const [rows, setRows] = useState<AdminRegistrant[] | undefined>(undefined)
  const [loadError, setLoadError] = useState('')
  const [filter, setFilter] = useState<'all' | 5 | 3 | Status>('all')
  const [q, setQ] = useState('')
  const [viewing, setViewing] = useState<AdminRegistrant | null>(null)
  const event = events?.find((e) => e.id === eventId)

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
          (filter === 'all' || r.km === filter || r.status === filter) &&
          (!q || r.name.toLowerCase().includes(q.toLowerCase()) || (/\d/.test(q) && r.phone.includes(q.replace(/\D/g, '')))),
      ),
    [all, filter, q],
  )
  const counts = {
    registered: all.filter((r) => r.status !== 'rejected').length,
    five: all.filter((r) => r.km === 5 && r.status !== 'rejected').length,
    three: all.filter((r) => r.km === 3 && r.status !== 'rejected').length,
    pending: all.filter((r) => r.status === 'pending').length,
  }

  function exportCsv() {
    // Screenshot links are signed and stop working after an hour.
    const head = ['Name', 'Age', 'Phone', 'Emergency', 'Distance (km)', 'Registered', 'Status', 'Payment screenshot (1-hour link)']
    const lines = shown.map((r) => [r.name, r.age ?? '', `+91${r.phone}`, `+91${r.emergency}`, r.km, formatDateTime(r.at), r.status, r.proof ?? ''])
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `registrations-batch-${batchLabel(event?.batch ?? 0)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const filters: { key: typeof filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 5, label: '5 KM' },
    { key: 3, label: '3 KM' },
    { key: 'pending', label: 'Pending' },
    { key: 'verified', label: 'Verified' },
    { key: 'rejected', label: 'Rejected' },
  ]

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-4">
        <select
          className="h-12 rounded-lg bg-band px-4 text-sm font-normal outline-none"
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
          className="h-12 w-64 rounded-lg bg-band px-4 text-sm font-normal outline-none focus:ring-2 focus:ring-ink/60"
        />
        <Button variant="outline" onClick={exportCsv} className="ml-auto h-12">
          Export CSV
        </Button>
      </div>

      <div className="mt-8 grid grid-cols-4 gap-6">
        {[
          ['Registered', counts.registered],
          ['5 KM', counts.five],
          ['3 KM', counts.three],
          ['Pending payment', counts.pending],
        ].map(([label, n]) => (
          <div key={label} className="rounded-xl border border-line p-5">
            <p className="font-display text-[40px] font-semibold leading-none">{n}</p>
            <p className="mt-2 text-xs uppercase tracking-[0.15em] text-faint">{label}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 flex gap-2">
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
      </div>

      <table className="mt-6 w-full text-left text-sm">
        <thead className="sticky top-20 bg-page">
          <tr className="border-b border-ink text-xs uppercase tracking-[0.12em] text-faint">
            {['Runner', 'Age', 'Phone', 'Emergency', 'Km', 'Payment', 'Registered', 'Status'].map((h) => (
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
              <td className="py-3">
                <a href={`tel:+91${r.phone}`} className="underline-offset-4 hover:underline">{formatPhone(r.phone)}</a>
              </td>
              <td className="py-3">
                <a href={`tel:+91${r.emergency}`} className="underline-offset-4 hover:underline">{formatPhone(r.emergency)}</a>
              </td>
              <td className="py-3 font-display font-semibold">{r.km}</td>
              <td className="py-3">
                <button type="button" onClick={() => setViewing(r)} aria-label={`View payment from ${r.name}`}>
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
                  {r.status === 'pending' && (
                    <>
                      <button type="button" aria-label="Verify" onClick={() => setStatus(r.id, 'verified')} className="h-8 w-8 rounded-full border border-line hover:bg-ink hover:text-page">✓</button>
                      <button type="button" aria-label="Reject" onClick={() => setStatus(r.id, 'rejected')} className="h-8 w-8 rounded-full border border-line hover:bg-ink hover:text-page">✕</button>
                    </>
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {loadError && <div className="mt-6"><FormBanner>{loadError}</FormBanner></div>}
      {rows === undefined && eventId && <p className="py-10 text-center text-sm text-muted">Loading registrations…</p>}
      {events?.length === 0 && <p className="py-10 text-center text-sm text-muted">Post a run on the Event tab first.</p>}
      {rows !== undefined && all.length === 0 && !loadError && <p className="py-10 text-center text-sm text-muted">No one has registered for this run yet.</p>}
      {all.length > 0 && shown.length === 0 && <p className="py-10 text-center text-sm text-muted">No registrations match.</p>}
      {viewing && (
        <ProofViewer reg={viewing} feeInr={event?.feeInr ?? 0} onClose={() => setViewing(null)} onSet={(s) => setStatus(viewing.id, s)} />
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
          eyebrow={`${nextEvent.title} — Batch ${batchLabel(nextEvent.batch)}`}
          title={tab === 'event' ? 'Event & Registrations' : 'Registrations'}
          description={tab === 'event' ? 'Publish the next run and keep its details up to date.' : 'Check payment screenshots and verify runners.'}
          aside={<span className="font-display text-[120px] font-semibold leading-none text-numeral">{batchLabel(nextEvent.batch)}</span>}
        />
        <section className="bg-band pb-28">
          <div className="container-site">{tab === 'event' ? <EventTab /> : <RegistrationsTab />}</div>
        </section>
      </main>
      <Footer />
    </>
  )
}
