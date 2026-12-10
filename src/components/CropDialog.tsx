import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import Cropper, { type Area, type Point } from 'react-easy-crop'
import { Button, cx } from './ui'

export interface CropSpec {
  aspect: number // width / height; the one selected to begin with when `ratios` offers a choice
  /** Shapes the admin can switch between in the dialog. One fixed shape when left out. */
  ratios?: { label: string; value: number }[]
  round?: boolean // circle guide (profile photos); the saved image is still square
  /** Longest side of the saved image, in pixels. */
  maxSize: number
  type: 'image/jpeg' | 'image/png'
}

/**
 * The only shapes an event cover may be: a story poster or a portrait one. The carousel images
 * after it are cropped to whichever the cover is (Admin → Event), and everywhere a cover is
 * shown takes the shape of the image (lib/hooks useImageRatio), so the card fits the poster.
 */
export const COVER_RATIOS = [
  { label: '9:16', value: 9 / 16 },
  { label: '3:4', value: 3 / 4 },
]
export type CoverShape = (typeof COVER_RATIOS)[number]

/** Which cover shape an image is (allowing for a pixel of rounding), or null if neither. */
export const coverShapeOf = (ratio: number) => COVER_RATIOS.find((r) => Math.abs(r.value - ratio) < 0.02) ?? null

export const CROPS = {
  cover: { aspect: 9 / 16, ratios: COVER_RATIOS, maxSize: 1600, type: 'image/jpeg' },
  qr: { aspect: 1, maxSize: 1024, type: 'image/png' }, // PNG keeps the code sharp enough to scan
  avatar: { aspect: 1, round: true, maxSize: 512, type: 'image/jpeg' },
} satisfies Record<string, CropSpec>

/** Cuts the chosen area out of the image and scales it down to the spec's size. */
async function cropToFile(src: string, area: Area, spec: CropSpec, name: string): Promise<File> {
  const img = new Image()
  img.src = src
  await img.decode()
  const scale = Math.min(1, spec.maxSize / Math.max(area.width, area.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(area.width * scale)
  canvas.height = Math.round(area.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff' // transparent PNGs/SVGs (e.g. QR codes) get a solid background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, spec.type, 0.88))
  if (!blob) throw new Error('crop failed')
  const ext = spec.type === 'image/png' ? 'png' : 'jpg'
  return new File([blob], `${name.replace(/\.[^.]+$/, '')}.${ext}`, { type: spec.type })
}

/**
 * Drag to position, slide to zoom, then "Use photo". Resolves with the cropped file,
 * or null when cancelled. Images the browser can't draw (e.g. HEIC outside Safari)
 * come back unchanged via onUnreadable so the caller can decide what to do.
 */
export function CropDialog({
  file,
  spec,
  title,
  onDone,
  onUnreadable,
  onSkip,
}: {
  file: File
  spec: CropSpec
  title: string
  /** `aspect` is the shape it was cropped to (the one picked, when the spec offers a choice). */
  onDone: (cropped: File | null, aspect?: number) => void
  onUnreadable: () => void
  /** Offers "Use without cropping" (site photos that may be shown whole); the caller uploads the original. */
  onSkip?: () => void
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [aspect, setAspect] = useState(spec.aspect)
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area | null>(null)
  const [busy, setBusy] = useState(false)

  // Made inside the effect (not useState) so StrictMode's mount/unmount/mount gets a
  // fresh URL instead of one the first cleanup already revoked.
  useEffect(() => {
    const url = URL.createObjectURL(file)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  // Check the browser can actually draw this image before showing the cropper.
  useEffect(() => {
    if (!src) return
    let live = true
    const img = new Image()
    img.onerror = () => live && onUnreadable()
    img.src = src
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per image
  }, [src])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onDone(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onDone])

  async function use() {
    if (!area || !src) return
    setBusy(true)
    try {
      onDone(await cropToFile(src, area, spec, file.name), aspect)
    } catch {
      onUnreadable()
    }
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[300] flex items-start justify-center overflow-y-auto bg-night/80 p-3 md:items-center md:p-6">
      <div className="my-auto w-full max-w-[560px] animate-rise rounded-2xl bg-page p-5 md:p-8">
        <p className="eyebrow text-faint">Crop</p>
        <h2 className="mt-2 text-[24px] font-light leading-tight md:text-[28px]">{title}</h2>
        {spec.ratios && spec.ratios.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-faint">Shape</span>
            {spec.ratios.map((r) => (
              <button
                key={r.label}
                type="button"
                aria-pressed={r.value === aspect}
                onClick={() => {
                  setAspect(r.value)
                  // Start the new shape centred rather than wherever the old one sat.
                  setCrop({ x: 0, y: 0 })
                  setZoom(1)
                }}
                className={cx(
                  'h-9 rounded-full px-4 text-sm transition-colors',
                  r.value === aspect ? 'bg-ink text-page' : 'border border-line text-muted hover:border-ink hover:text-ink',
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
        <div className="relative mt-5 h-[300px] overflow-hidden rounded-xl bg-night md:mt-6 md:h-[360px]">
          {src && <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            cropShape={spec.round ? 'round' : 'rect'}
            showGrid={!spec.round}
            minZoom={1}
            maxZoom={4}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => setArea(pixels)}
          />}
        </div>
        <label className="mt-6 flex items-center gap-4 text-sm">
          <span className="text-faint">Zoom</span>
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-ink"
          />
        </label>
        <p className="mt-2 text-xs text-faint">Drag the image to position it.</p>
        <div className="mt-6 flex gap-3">
          <Button type="button" onClick={use} disabled={!area || busy} className="flex-1">
            {busy ? 'Cropping…' : 'Use photo'}
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => onDone(null)}>
            Cancel
          </Button>
        </div>
        {onSkip && (
          <button type="button" disabled={busy} onClick={onSkip} className="mt-4 w-full text-sm text-muted underline underline-offset-4 hover:text-ink">
            Use without cropping
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
