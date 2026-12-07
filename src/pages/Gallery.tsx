import { useCallback, useEffect, useRef, useState } from 'react'
import { Footer, Nav } from '../components/SiteChrome'
import { SketchXFlowBand } from '../components/SketchXFlowCredit'
import { PageHeaderBand, PhotoVeil, Reveal, cx } from '../components/ui'
import { type Photo } from '../data/site'
import { useSitePhotoState, useSitePhotos } from '../lib/content'

const pad = (n: number) => String(n).padStart(2, '0')

function ArrowButton({ dir, onClick, className }: { dir: 'prev' | 'next'; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 'prev' ? 'Previous photo' : 'Next photo'}
      className={cx('flex h-10 w-10 items-center justify-center rounded-full bg-page/90 text-ink transition hover:bg-page', className)}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className={dir === 'prev' ? 'rotate-180' : ''}>
        <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

/** Full-width 21:9 carousel with a thumbnail strip, different from Home's. */
function GalleryCarousel({ photos, onOpen }: { photos: Photo[]; onOpen: (i: number) => void }) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const n = photos.length

  useEffect(() => {
    if (paused || n < 2) return
    const id = window.setTimeout(() => setActive((a) => (a + 1) % n), 5000)
    return () => window.clearTimeout(id)
  }, [active, paused, n])

  useEffect(() => {
    strip.current?.children[active]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
  }, [active])

  // The list can shrink after an Admin → Media edit; start over rather than point past the end.
  useEffect(() => {
    if (active >= n && n > 0) setActive(0)
  }, [active, n])

  if (n === 0) return null
  const [event, date] = (photos[active] ?? photos[0]).caption.split(' · ')
  return (
    <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} className="group">
      {/* 21:9 is a thin strip on a phone, so it's 4:3 there. */}
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-band md:aspect-[21/9]">
        {photos.map((p, i) => (
          <button
            key={`${i}-${p.src}`}
            type="button"
            tabIndex={i === active ? 0 : -1}
            onClick={() => onOpen(i)}
            aria-label={`Open ${p.caption}`}
            className={cx('absolute inset-0 transition-opacity duration-[800ms]', i === active ? 'opacity-100' : 'pointer-events-none opacity-0')}
          >
            {p.fit === 'contain' ? (
              <>
                {/* Blurred, dimmed copy fills the sides so a tall photo can show in full. */}
                <img src={p.src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-75" />
                <img src={p.src} alt={p.alt} className="relative h-full w-full object-contain" />
              </>
            ) : (
              <img
                src={p.src}
                alt={p.alt}
                style={{ objectPosition: p.position, transformOrigin: p.position }}
                className={cx('h-full w-full object-cover', i === active && 'animate-kenburns')}
              />
            )}
          </button>
        ))}
        <PhotoVeil />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-[linear-gradient(to_top,rgba(43,43,43,.7),rgba(43,43,43,0))]" />
        <div className="pointer-events-none absolute bottom-8 left-8 text-chalk">
          <p className="text-xs uppercase tracking-[0.15em] text-chalk/80">
            {event}
            {date && ` · ${date}`}
          </p>
          <p className="mt-2 font-display text-lg font-semibold">
            {pad(active + 1)} / {pad(n)}
          </p>
        </div>
        <ArrowButton dir="prev" onClick={() => setActive((active - 1 + n) % n)} className="absolute left-5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" />
        <ArrowButton dir="next" onClick={() => setActive((active + 1) % n)} className="absolute right-5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" />
      </div>
      {/* The active thumb's outline sits 4px outside it, so pad the strip so its scroll box
          doesn't clip it (the negative margin keeps the thumbs lined up with the photo). Phones
          hide the scrollbar (the strip still swipes); computers keep it for mouse users. */}
      <div
        ref={strip}
        className="-mx-1.5 mt-3 flex gap-2 overflow-x-auto p-1.5 max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden"
      >
        {photos.map((p, i) => (
          <button
            key={`${i}-${p.src}`}
            type="button"
            onClick={() => setActive(i)}
            aria-label={`Show ${p.caption}`}
            aria-current={i === active}
            className={cx(
              'h-16 w-28 shrink-0 overflow-hidden rounded-md transition-opacity',
              i === active ? 'opacity-100 outline-2 outline-offset-2 outline-ink' : 'opacity-50 hover:opacity-80',
            )}
          >
            <img src={p.src} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  )
}

function Lightbox({ photos, index, onClose, onMove }: { photos: Photo[]; index: number; onClose: () => void; onMove: (i: number) => void }) {
  const n = photos.length
  const prev = useCallback(() => onMove((index - 1 + n) % n), [index, n, onMove])
  const next = useCallback(() => onMove((index + 1) % n), [index, n, onMove])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'ArrowRight') next()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose, prev, next])
  const p = photos[index]
  return (
    <div role="dialog" aria-modal="true" aria-label={p.caption} className="fixed inset-0 z-[100] flex flex-col bg-night/95 animate-rise [animation-duration:250ms]">
      <div className="flex items-center justify-between px-8 py-5 text-sm text-chalk/60">
        <span>
          {index + 1} / {n} · {p.caption}
        </span>
        <button type="button" onClick={onClose} aria-label="Close" className="text-2xl leading-none text-chalk/80 hover:text-chalk">
          ×
        </button>
      </div>
      <div className="relative flex flex-1 items-center justify-center px-24">
        <img src={p.src} alt={p.alt} className="max-h-[72vh] max-w-full rounded-lg object-contain" />
        <ArrowButton dir="prev" onClick={prev} className="absolute left-8" />
        <ArrowButton dir="next" onClick={next} className="absolute right-8" />
      </div>
      <div className="flex justify-center gap-2 overflow-x-auto px-8 py-5">
        {photos.map((ph, i) => (
          <button
            key={ph.src}
            type="button"
            onClick={() => onMove(i)}
            aria-label={`Show ${ph.caption}`}
            className={cx('h-12 w-20 shrink-0 overflow-hidden rounded', i === index ? 'opacity-100 outline-2 outline-chalk' : 'opacity-40 hover:opacity-70')}
          >
            <img src={ph.src} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Gallery() {
  // Both edited in Admin → Media.
  const galleryCarousel = useSitePhotos('gallery_carousel')
  const { photos: galleryPhotos, loading: galleryLoading } = useSitePhotoState('gallery')
  // One list for the viewer: carousel photos first, then the grid.
  const all = [...galleryCarousel, ...galleryPhotos]
  const [open, setOpen] = useState<number | null>(null)
  return (
    <>
      <Nav />
      <main>
        <PageHeaderBand eyebrow="Archive · Full-Colour Frames" title="Gallery" description="Every morning run, captured in full colour." />
        <section className="bg-page py-16">
          <div className="container-site">
            <GalleryCarousel photos={galleryCarousel} onOpen={(i) => setOpen(i)} />
          </div>
          {/* Builder credit between the carousel and the grid, outside the container so it runs edge to edge. */}
          <SketchXFlowBand className="mt-10 md:mt-16" />
          <div className="container-site">
            {galleryLoading ? (
              <div aria-busy="true" className="mt-10 grid grid-cols-2 gap-4 md:mt-16 md:grid-cols-3 md:gap-6">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-band" />
                ))}
              </div>
            ) : galleryPhotos.length === 0 ? (
              <p className="mt-16 text-[17px] text-muted">Photos from our runs will appear here.</p>
            ) : (
              <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-6 md:mt-16 md:grid-cols-3 md:gap-6">
                {galleryPhotos.map((p, i) => (
                  <Reveal key={`${i}-${p.src}`} delay={(i % 3) * 80}>
                    <button type="button" onClick={() => setOpen(galleryCarousel.length + i)} className="group block w-full text-left">
                      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-band">
                        <img
                          src={p.src}
                          alt={p.alt}
                          loading="lazy"
                          style={{ objectPosition: p.position }}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                        <PhotoVeil />
                      </div>
                      <p className="mt-3 text-sm">{p.caption}</p>
                    </button>
                  </Reveal>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
      <Footer />
      {open !== null && <Lightbox photos={all} index={open} onClose={() => setOpen(null)} onMove={setOpen} />}
    </>
  )
}
