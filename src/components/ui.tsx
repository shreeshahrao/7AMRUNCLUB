import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'
import { useInView } from '../lib/hooks'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export function Arrow({ className = '' }: { className?: string }) {
  return (
    <svg
      className={cx('h-4 w-4 transition-transform duration-200 group-hover:translate-x-1', className)}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

type Variant = 'primary' | 'outline' | 'pill'

const buttonClass: Record<Variant, string> = {
  primary:
    'h-14 rounded-lg bg-ink px-8 font-medium text-page hover:-translate-y-0.5 active:scale-[0.98]',
  outline:
    'h-14 rounded-lg border border-ink px-8 font-medium text-ink hover:bg-ink hover:text-page active:scale-[0.98]',
  pill: 'h-12 rounded-full border border-ink bg-page px-8 font-normal text-ink hover:bg-ink hover:text-page',
}

const base =
  'group inline-flex items-center justify-center gap-2 text-[15px] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40'

export function ButtonLink({
  to,
  variant = 'primary',
  arrow,
  className,
  children,
}: {
  to: string
  variant?: Variant
  arrow?: boolean
  className?: string
  children: ReactNode
}) {
  const cls = cx(base, buttonClass[variant], className)
  // Outside links (e.g. Instagram) open in a new tab.
  if (/^https?:\/\//.test(to)) {
    return (
      <a href={to} target="_blank" rel="noreferrer" className={cls}>
        {children}
        {arrow && <Arrow />}
      </a>
    )
  }
  // In-page anchors need a plain <a> so the browser scrolls to the section.
  if (to.startsWith('#')) {
    return (
      <a href={to} className={cls}>
        {children}
        {arrow && <Arrow />}
      </a>
    )
  }
  return (
    <Link to={to} className={cls}>
      {children}
      {arrow && <Arrow />}
    </Link>
  )
}

export function Button({
  variant = 'primary',
  arrow,
  className,
  children,
  ...rest
}: ComponentProps<'button'> & { variant?: Variant; arrow?: boolean }) {
  return (
    <button className={cx(base, buttonClass[variant], className)} {...rest}>
      {children}
      {arrow && <Arrow />}
    </button>
  )
}

export function Chip({ children, active }: { children: ReactNode; active?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full border px-3 py-1 text-xs font-normal',
        active ? 'border-ink bg-ink text-page' : 'border-line bg-page text-ink/80',
      )}
    >
      {children}
    </span>
  )
}

/** "View on Google Maps" for a run's meeting point; opens in a new tab. */
export function MapLink({ href, className }: { href: string; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cx('inline-flex items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline', className)}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="12" cy="9.5" r="2.5" stroke="currentColor" strokeWidth="1.6" />
      </svg>
      View on Google Maps
      <span aria-hidden="true">↗</span>
    </a>
  )
}

/**
 * Even 10% white layer laid over a photo, used on every Home, Gallery and Register image.
 * The parent must be `relative` (or absolutely positioned). Change the strength here.
 */
export function PhotoVeil() {
  return <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white/10 dark:bg-transparent" />
}

/** Fades and rises 28px into view once 15% of it is visible. */
export function Reveal({
  children,
  delay = 0,
  className,
  as: Tag = 'div',
}: {
  children: ReactNode
  delay?: number
  className?: string
  as?: 'div' | 'section' | 'article' | 'li'
}) {
  const { ref, inView } = useInView<HTMLDivElement>()
  return (
    <Tag
      ref={ref as never}
      className={cx(inView ? 'animate-rise' : 'opacity-0', className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </Tag>
  )
}

/** Numbered eyebrow + light Poppins title, the approved design's section header. */
export function SectionHeader({
  eyebrow,
  title,
  description,
  size = 'lg',
  aside,
}: {
  eyebrow: string
  title: ReactNode
  description?: ReactNode
  size?: 'lg' | 'md'
  aside?: ReactNode
}) {
  return (
    <Reveal className="mb-8 flex flex-col items-start gap-5 md:mb-12 md:flex-row md:items-end md:justify-between md:gap-8">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2
          className={cx(
            'mt-4 font-light leading-[1.05] tracking-[-0.025em] text-ink',
            size === 'lg' ? 'text-[38px] md:text-[56px]' : 'text-[34px] md:text-[48px]',
          )}
        >
          {title}
        </h2>
        {description && <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted">{description}</p>}
      </div>
      {aside}
    </Reveal>
  )
}

/** Grey header band used on Registration, Gallery, Profile and the admin pages. */
export function PageHeaderBand({
  eyebrow,
  title,
  description,
  aside,
}: {
  eyebrow: string
  title: string
  description?: string
  aside?: ReactNode
}) {
  return (
    <section className="relative overflow-hidden bg-band pb-10 pt-28 md:pb-16 md:pt-[152px]">
      <div className="container-site relative flex flex-col items-start gap-6 md:flex-row md:items-end md:justify-between md:gap-8">
        <div className="animate-rise">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-4 text-[40px] font-light leading-none tracking-[-0.025em] md:text-[60px]">{title}</h1>
          {description && <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-muted md:mt-6 md:text-[17px]">{description}</p>}
        </div>
        {aside}
      </div>
      <p
        aria-hidden="true"
        className="pointer-events-none absolute right-[6%] top-[72px] -rotate-[8deg] font-script text-[64px] leading-none text-ink/[0.07] md:top-[96px] md:text-[120px]"
      >
        7AM Run Club
      </p>
    </section>
  )
}

export { cx }
