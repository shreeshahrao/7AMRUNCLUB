import { createPortal } from 'react-dom'
import QrScanner from 'qr-scanner'
import { useEffect, useRef, useState } from 'react'
import { kmLabel } from '../data/site'
import { checkInByCode, parseCheckin, type CheckInResult } from '../lib/registrations'
import { cx } from './ui'

/**
 * Full-screen camera for the start line: point it at a runner's check-in QR and they're marked
 * present for this run. Each scan shows a big green / amber / red card for ~3 seconds, then it's
 * ready for the next runner. The same code is ignored for a few seconds so it isn't read twice.
 */
export function AttendanceScanner({
  eventId,
  title,
  adminId,
  checkedIn,
  confirmed,
  onCheckedIn,
  onClose,
}: {
  eventId: string
  title: string
  adminId: string
  checkedIn: number
  confirmed: number
  /** A runner was just marked present (not called for "already" or refusals). */
  onCheckedIn: (registrationId: string, at: string) => void
  onClose: () => void
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [cameraError, setCameraError] = useState('')
  const [result, setResult] = useState<CheckInResult | null>(null)
  // Latest values for the scanner callback, which is created once.
  const busy = useRef(false)
  const recent = useRef(new Map<string, number>())
  const onCheckedInRef = useRef(onCheckedIn)
  onCheckedInRef.current = onCheckedIn

  useEffect(() => {
    if (!frame.current) return
    // A fresh <video> per scanner: QrScanner switches off its element's camera a moment after
    // destroy(), which would blank a new scanner sharing the same element (React mounts twice in dev).
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.className = 'h-full w-full object-cover'
    frame.current.prepend(video)
    let clearTimer: number | undefined
    const scanner = new QrScanner(
      video,
      async ({ data }) => {
        const now = Date.now()
        if (busy.current || now - (recent.current.get(data) ?? 0) < 4000) return
        recent.current.set(data, now)
        busy.current = true
        const code = parseCheckin(data)
        const res: CheckInResult = code ? await checkInByCode(eventId, code, adminId) : { kind: 'unknown' }
        if (res.kind === 'ok') {
          onCheckedInRef.current(res.id, res.at)
          navigator.vibrate?.(120)
        } else {
          navigator.vibrate?.([60, 60, 60])
        }
        setResult(res)
        window.clearTimeout(clearTimer)
        clearTimer = window.setTimeout(() => setResult(null), 3000)
        busy.current = false
      },
      {
        preferredCamera: 'environment',
        highlightCodeOutline: true,
        maxScansPerSecond: 8,
        // The whole picture, not just a centre square: a phone held close fills the frame and
        // its corners would fall outside a smaller region. Scaled to 720px on the long side.
        calculateScanRegion: (v) => {
          const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight))
          return {
            x: 0,
            y: 0,
            width: v.videoWidth,
            height: v.videoHeight,
            downScaledWidth: Math.round(v.videoWidth * k),
            downScaledHeight: Math.round(v.videoHeight * k),
          }
        },
      },
    )
    scanner.start().catch((e: unknown) => {
      const msg = String(e instanceof Error ? e.message : e)
      setCameraError(
        /permission|denied|NotAllowed/i.test(msg)
          ? 'Camera access is blocked. Allow the camera for this site in your browser settings, then open the scanner again.'
          : /no camera|NotFound/i.test(msg)
            ? 'No camera found on this device.'
            : "Couldn't start the camera. Close other apps using it and try again.",
      )
    })
    return () => {
      window.clearTimeout(clearTimer)
      scanner.destroy()
      video.remove()
    }
  }, [eventId, adminId])

  // Escape closes it on a laptop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const card = result && describe(result)

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Scan attendance for ${title}`} className="fixed inset-0 z-[150] flex flex-col bg-night text-chalk">
      <div className="flex items-center justify-between gap-4 px-5 py-4 md:px-8">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.18em] text-chalk/50">Scan attendance</p>
          <p className="mt-1 truncate text-[17px] font-medium">{title}</p>
        </div>
        <p className="shrink-0 text-right">
          <span className="font-display text-[28px] font-semibold leading-none">{checkedIn}</span>
          <span className="text-chalk/60"> / {confirmed}</span>
          <span className="block text-[11px] uppercase tracking-[0.15em] text-chalk/50">checked in</span>
        </p>
      </div>

      <div ref={frame} className="relative flex-1 overflow-hidden bg-black">
        {cameraError ? (
          <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
            <p className="max-w-[360px] text-[15px] text-chalk/80">{cameraError}</p>
          </div>
        ) : (
          !card && (
            <p className="absolute inset-x-0 bottom-6 text-center text-sm text-chalk/80 [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]">
              Point the camera at the runner's check-in QR
            </p>
          )
        )}
        {card && (
          <div role="status" className={cx('absolute inset-x-4 bottom-4 animate-rise rounded-2xl p-5 shadow-2xl md:inset-x-auto md:left-1/2 md:w-[440px] md:-translate-x-1/2', card.cls)}>
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] opacity-80">{card.label}</p>
            <p className="mt-1 font-display text-[26px] font-semibold leading-tight">{card.title}</p>
            {card.detail && <p className="mt-1 text-[15px] opacity-90">{card.detail}</p>}
          </div>
        )}
      </div>

      <div className="px-5 py-4 md:px-8">
        <button
          type="button"
          onClick={onClose}
          className="h-12 w-full rounded-lg bg-chalk text-[15px] font-medium text-night transition-opacity hover:opacity-90 md:w-auto md:px-10"
        >
          Done scanning
        </button>
      </div>
    </div>,
    document.body,
  )
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

function describe(r: CheckInResult): { label: string; title: string; detail?: string; cls: string } {
  const green = 'bg-[#16a34a] text-white'
  const amber = 'bg-[#f59e0b] text-[#1c1917]'
  const red = 'bg-[#dc2626] text-white'
  switch (r.kind) {
    case 'ok':
      return { label: 'Checked in', title: r.name, detail: kmLabel(r.km, r.warmup), cls: green }
    case 'already':
      return { label: 'Already checked in', title: r.name, detail: `Marked present at ${time(r.at)}`, cls: amber }
    case 'not-confirmed':
      return {
        label: 'Not confirmed',
        title: r.name,
        detail: r.status === 'rejected' ? 'Their payment was rejected.' : "Their payment hasn't been verified yet.",
        cls: red,
      }
    case 'other-run':
      return { label: 'Wrong run', title: r.name, detail: `Registered for ${r.run}, not this run.`, cls: red }
    case 'error':
      return { label: 'No connection', title: 'Try again', detail: "Couldn't reach the server. Check the internet and scan again.", cls: red }
    default:
      return { label: 'Not recognised', title: 'Not a 7AM check-in QR', detail: 'Ask the runner to open their race pass.', cls: red }
  }
}
