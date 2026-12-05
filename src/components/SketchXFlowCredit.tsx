import { cx } from './ui'

/**
 * Credit for the site's builder and host, as a bordered card whose whole face links to
 * sketchxflow.com. The mark is SketchXFlow's own (from sketchxflow.com), so it keeps its orange.
 */
export function SketchXFlowCard({ className }: { className?: string }) {
  return (
    <a
      href="https://sketchxflow.com"
      target="_blank"
      rel="noopener"
      // Wraps when narrow, so the button drops under the name instead of spilling out.
      className={cx(
        'group flex flex-wrap items-center justify-between gap-x-3 gap-y-3 rounded-xl border border-line bg-page px-4 py-3.5 transition-colors hover:bg-band md:gap-x-4 md:px-5 md:py-4',
        className,
      )}
    >
      {/* basis-0 + flex-1: the name side shrinks (the tagline wraps) before the button drops below. */}
      <span className="flex min-w-[140px] flex-1 basis-0 items-center gap-3">
        <svg width="26" height="28" viewBox="9 2 52 56" fill="none" aria-hidden="true" className="shrink-0">
          <path
            d="M26 5 L40 25 L26 39 L12 25 Z M24.9 23.79 A3 3 0 1 1 27.1 23.79 L27.1 37.9 L24.9 37.9 Z"
            fill="#0A0A0B"
            fillRule="evenodd"
          />
          <path d="M26 43 C 30 53, 40 55, 44 49 C 48 43, 54 45, 58 51" stroke="#BF3A1B" strokeWidth="5.5" strokeLinecap="round" />
        </svg>
        <span className="min-w-0 text-left leading-tight">
          <span className="block text-[11px] uppercase tracking-[0.18em] text-faint">Powered by</span>
          <span className="block text-[16px] font-semibold tracking-tight text-ink">SketchXFlow</span>
          {/* SketchXFlow's "one prompt → full site", said the way a person would. */}
          {/* text-balance: when it wraps, two even lines instead of "is live." left on its own. */}
          <span className="mt-0.5 block text-balance text-[12px] text-muted">One prompt, and your full site is live.</span>
        </span>
      </span>
      {/* Looks like a button so it reads as something to tap; the whole card is the link. */}
      <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-ink px-4 text-[13px] font-medium text-page transition-transform group-hover:-translate-y-0.5">
        Build Yours <span aria-hidden="true">→</span>
      </span>
    </a>
  )
}

/** The card centred at a readable width, for placing between a page's sections. */
export function SketchXFlowBand({ className }: { className?: string }) {
  return (
    <div className={cx('container-site', className)}>
      <SketchXFlowCard className="mx-auto max-w-[560px]" />
    </div>
  )
}
