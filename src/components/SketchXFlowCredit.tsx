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
      // Three lines on every screen: "Powered by SketchXFlow", the tagline, a full-width button.
      className={cx(
        'group flex flex-col gap-2.5 rounded-xl border border-line bg-page px-4 py-3.5 transition-colors hover:bg-band md:px-5',
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-3">
        <svg width="26" height="28" viewBox="9 2 52 56" fill="none" aria-hidden="true" className="shrink-0">
          <path
            d="M26 5 L40 25 L26 39 L12 25 Z M24.9 23.79 A3 3 0 1 1 27.1 23.79 L27.1 37.9 L24.9 37.9 Z"
            fill="#0A0A0B"
            fillRule="evenodd"
          />
          <path d="M26 43 C 30 53, 40 55, 44 49 C 48 43, 54 45, 58 51" stroke="#BF3A1B" strokeWidth="5.5" strokeLinecap="round" />
        </svg>
        <span className="min-w-0 text-left leading-tight">
          {/* One line: "Powered by" and the name side by side. */}
          <span className="block whitespace-nowrap">
            <span className="text-[11px] uppercase tracking-[0.18em] text-faint">Powered by</span>{' '}
            <span className="text-[16px] font-semibold tracking-tight text-ink">SketchXFlow</span>
          </span>
          {/* SketchXFlow's "one prompt → full site", said the way a person would. */}
          <span className="mt-1 block text-balance text-[13px] text-muted">One prompt, and your full site is live.</span>
        </span>
      </span>
      {/* Looks like a button so it reads as something to tap; the whole card is the link. */}
      <span className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink px-5 text-[14px] font-medium text-page transition-transform group-hover:-translate-y-0.5">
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
