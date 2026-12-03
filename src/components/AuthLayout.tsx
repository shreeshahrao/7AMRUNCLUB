import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Photo } from '../data/site'
import { Footer } from './SiteChrome'
import { cx } from './ui'

function PhotoPanel({
  photos,
  wordmark,
  subline,
  tag,
}: {
  photos: Photo[]
  wordmark: string
  subline: ReactNode
  tag?: ReactNode
}) {
  const [rawActive, setActive] = useState(0)
  useEffect(() => {
    if (photos.length < 2) return
    const id = window.setInterval(() => setActive((v) => (v + 1) % photos.length), 6000)
    return () => window.clearInterval(id)
  }, [photos.length])
  // Photos come from Admin → Media and can change in number; stay inside the list.
  const active = photos.length ? rawActive % photos.length : 0
  return (
    <div className="relative overflow-hidden bg-ink">
      {photos.map((p, i) => (
        <img
          key={p.src + i}
          src={p.src}
          alt=""
          style={{ objectPosition: p.position ?? 'center 30%', transformOrigin: p.position ?? 'center' }}
          className={cx(
            'absolute inset-0 h-full w-full object-cover transition-opacity duration-[1200ms]',
            i === active ? 'animate-kenburns opacity-100' : 'opacity-0',
          )}
        />
      ))}
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(43,43,43,.75)_0%,rgba(43,43,43,0)_60%)]" />
      {tag && <div className="absolute right-12 top-10">{tag}</div>}
      <div className="absolute bottom-12 left-16 text-page">
        <p aria-hidden="true" className="origin-left -rotate-[8deg] animate-write font-script text-[clamp(64px,6.5vw,96px)] leading-none">
          {wordmark}
        </p>
        <p className="mt-8 text-[17px] text-page/80">{subline}</p>
        <div className="mt-5 flex gap-2" aria-hidden="true">
          {photos.map((p, i) => (
            <span
              key={p.src + i}
              className={cx('h-1.5 rounded-full transition-all duration-300', i === active ? 'w-6 bg-page' : 'w-1.5 bg-page/50')}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * Split screen shared by Login, Forgot password, Sign Up and Admin Login:
 * photo 55% | form 45% (mirrored on Sign Up), no nav bar, standard footer below.
 */
export function AuthLayout({
  photos,
  wordmark,
  subline,
  tag,
  mirrored = false,
  topRight,
  children,
}: {
  photos: Photo[]
  wordmark: string
  subline: ReactNode
  tag?: ReactNode
  mirrored?: boolean
  topRight?: ReactNode
  children: ReactNode
}) {
  const panel = <PhotoPanel photos={photos} wordmark={wordmark} subline={subline} tag={tag} />
  const form = (
    <div className="relative flex items-center justify-center bg-page px-12 py-24">
      <Link to="/" className="absolute left-1/2 top-10 -translate-x-1/2 font-display text-[15px] font-semibold tracking-[0.08em] hover:opacity-70">
        7AMRUNCLUB
      </Link>
      {topRight && <div className="absolute right-12 top-10">{topRight}</div>}
      <div className="-mt-6 w-full max-w-[400px]">{children}</div>
    </div>
  )
  return (
    <>
      <main
        // min-height (not height) so a long form grows the split area instead of overlapping the footer.
        className={cx('grid min-h-[max(100svh,720px)]', mirrored ? 'grid-cols-[45fr_55fr]' : 'grid-cols-[55fr_45fr]')}
      >
        {mirrored ? (
          <>
            {form}
            {panel}
          </>
        ) : (
          <>
            {panel}
            {form}
          </>
        )}
      </main>
      <Footer />
    </>
  )
}

/** Heading + sub-text block that every account form starts with. */
export function FormIntro({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }) {
  return (
    <div className="mb-10 animate-rise">
      {eyebrow && <p className="eyebrow mb-3 text-faint">{eyebrow}</p>}
      <h1 tabIndex={-1} className="text-3xl font-light leading-[1.2] tracking-[-0.02em] outline-none">
        {title}
      </h1>
      {sub && <p className="mt-2 text-[15px] leading-6 text-faint">{sub}</p>}
    </div>
  )
}
