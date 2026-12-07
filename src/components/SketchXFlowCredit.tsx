import { cx } from './ui'

/** SketchXFlow's own mark (from sketchxflow.com), so it keeps its orange. */
function Mark({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={(size * 28) / 26} viewBox="9 2 52 56" fill="none" aria-hidden="true" className={cx('text-[#0A0A0B] dark:text-ink', className)}>
      <path
        d="M26 5 L40 25 L26 39 L12 25 Z M24.9 23.79 A3 3 0 1 1 27.1 23.79 L27.1 37.9 L24.9 37.9 Z"
        // The diamond follows the text colour (near-black in light mode, light in dark); the swoosh stays orange.
        fill="currentColor"
        fillRule="evenodd"
      />
      <path d="M26 43 C 30 53, 40 55, 44 49 C 48 43, 54 45, 58 51" stroke="#BF3A1B" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  )
}

/** "Powered by SketchXFlow" on one line, beside the mark. */
function PoweredBy() {
  return (
    <span className="flex shrink-0 items-center gap-3">
      <Mark className="shrink-0" />
      <span className="whitespace-nowrap leading-tight">
        <span className="text-[11px] uppercase tracking-[0.18em] text-faint">Powered by</span>{' '}
        <span className="text-[16px] font-semibold tracking-tight text-ink">SketchXFlow</span>
      </span>
    </span>
  )
}

// SketchXFlow's "one prompt → full site", said the way a person would.
const TAGLINE = 'One prompt, and your full site is live.'

/** Looks like a button so it reads as something to tap; the whole card or strip is the link. */
function BuildYours({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink px-5 font-medium text-page transition-transform group-hover:-translate-y-0.5',
        // Compact (Login card): smaller on phones so the photo above keeps its height; full size from md up.
        compact ? 'h-8 text-[13px] md:h-10 md:text-[14px]' : 'h-10 text-[14px]',
      )}
    >
      Build Yours <span aria-hidden="true">→</span>
    </span>
  )
}

/** Login's credit: a bordered card with three lines everywhere; the whole card links to sketchxflow.com. */
export function SketchXFlowCard({ className }: { className?: string }) {
  return (
    <a
      href="https://sketchxflow.com"
      target="_blank"
      rel="noopener"
      className={cx(
        // Smaller text, padding and button on phones, so the Login photo above can stay tall.
        'group flex flex-col gap-2 rounded-xl border border-line bg-page px-3.5 py-2.5 transition-colors hover:bg-band md:gap-2.5 md:px-5 md:py-3.5',
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5 md:gap-3">
        <Mark className="h-6 w-[22px] shrink-0 md:h-7 md:w-[26px]" />
        <span className="min-w-0 text-left leading-tight">
          <span className="block whitespace-nowrap">
            <span className="text-[10px] uppercase tracking-[0.18em] text-faint md:text-[11px]">Powered by</span>{' '}
            <span className="text-[14px] font-semibold tracking-tight text-ink md:text-[16px]">SketchXFlow</span>
          </span>
          <span className="mt-0.5 block text-balance text-[12px] text-muted md:mt-1 md:text-[13px]">{TAGLINE}</span>
        </span>
      </span>
      <BuildYours compact />
    </a>
  )
}

/**
 * The other pages' credit: a slim grey strip running edge to edge, linking to sketchxflow.com.
 * From md up it is one row (credit left, tagline centre, button right); on phones it stacks centred.
 * Place it directly in a full-width section, not inside container-site. No border of its own:
 * pages add a line (border-t / border-b) only on an edge where the strip meets another grey area.
 */
export function SketchXFlowBand({ className }: { className?: string }) {
  return (
    <a
      href="https://sketchxflow.com"
      target="_blank"
      rel="noopener"
      className={cx('group block w-full border-line bg-band transition-colors hover:bg-pill', className)}
    >
      <span className="container-site flex flex-col items-center gap-2.5 py-4 text-center md:flex-row md:justify-between md:gap-8 md:py-3.5">
        <PoweredBy />
        <span className="text-balance text-[14px] text-muted md:flex-1">{TAGLINE}</span>
        <BuildYours />
      </span>
    </a>
  )
}
