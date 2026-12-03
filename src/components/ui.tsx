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

/**
 * Even 20% white layer laid over a photo, used on every Home and Gallery image.
 * The parent must be `relative` (or absolutely positioned). Change the strength here.
 */
export function PhotoVeil() {
  return <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white/20" />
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
    <Reveal className="mb-12 flex items-end justify-between gap-8">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2
          className={cx(
            'mt-4 font-light tracking-[-0.025em] text-ink',
            size === 'lg' ? 'text-[56px] leading-[1.05]' : 'text-[48px] leading-[1.05]',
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
    <section className="relative overflow-hidden bg-band pb-16 pt-[152px]">
      <div className="container-site relative flex items-end justify-between gap-8">
        <div className="animate-rise">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-4 text-[60px] font-light leading-none tracking-[-0.025em]">{title}</h1>
          {description && <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted">{description}</p>}
        </div>
        {aside}
      </div>
      <p
        aria-hidden="true"
        className="pointer-events-none absolute right-[6%] top-[96px] -rotate-[8deg] font-script text-[120px] leading-none text-ink/[0.07]"
      >
        7AM Run Club
      </p>
    </section>
  )
}

export { cx }
