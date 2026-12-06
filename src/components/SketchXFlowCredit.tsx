import type { CSSProperties } from 'react'
import { cx } from './ui'

/** SketchXFlow's own mark (from sketchxflow.com), so it keeps its orange. */
function Mark({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={(size * 28) / 26} viewBox="9 2 52 56" fill="none" aria-hidden="true" className={className}>
      <path
        d="M26 5 L40 25 L26 39 L12 25 Z M24.9 23.79 A3 3 0 1 1 27.1 23.79 L27.1 37.9 L24.9 37.9 Z"
        fill="#0A0A0B"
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
function BuildYours() {
  return (
    <span className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink px-5 text-[14px] font-medium text-page transition-transform group-hover:-translate-y-0.5">
      Build Yours <span aria-hidden="true">→</span>
    </span>
  )
}

// A design-canvas dot grid on light grey, so the card never reads as an empty box.
const canvas: CSSProperties = {
  backgroundColor: '#f2f2f2',
  backgroundImage: 'radial-gradient(circle, rgba(43, 43, 43, 0.14) 1px, transparent 1.3px)',
  backgroundSize: '16px 16px',
}

/** Login's credit: a card with three lines everywhere; the whole card links to sketchxflow.com. */
export function SketchXFlowCard({ className }: { className?: string }) {
  return (
    <a
      href="https://sketchxflow.com"
      target="_blank"
      rel="noopener"
      style={canvas}
      className={cx(
        'group flex flex-col gap-2.5 rounded-xl border border-line px-4 py-3.5 transition-colors hover:border-ink/40 md:px-5',
        className,
      )}
    >
      {/* Centred as a group so it lines up with the centred button below. */}
      <span className="flex min-w-0 items-center justify-center gap-3">
        <Mark className="shrink-0" />
        <span className="min-w-0 text-left leading-tight">
          <span className="block whitespace-nowrap">
            <span className="text-[11px] uppercase tracking-[0.18em] text-faint">Powered by</span>{' '}
            <span className="text-[16px] font-semibold tracking-tight text-ink">SketchXFlow</span>
          </span>
          <span className="mt-1 block text-balance text-[13px] text-muted">{TAGLINE}</span>
        </span>
      </span>
      <BuildYours />
    </a>
  )
}

/**
 * The other pages' credit: a slim grey strip running edge to edge, linking to sketchxflow.com.
 * From md up it is one row (credit left, tagline centre, button right); on phones it stacks centred.
 * Place it directly in a full-width section, not inside container-site.
 */
export function SketchXFlowBand({ className }: { className?: string }) {
  return (
    <a
      href="https://sketchxflow.com"
      target="_blank"
      rel="noopener"
      className={cx('group block w-full border-y border-line bg-band transition-colors hover:bg-pill', className)}
    >
      <span className="container-site flex flex-col items-center gap-2.5 py-4 text-center md:flex-row md:justify-between md:gap-8 md:py-3.5">
        <PoweredBy />
        <span className="text-balance text-[14px] text-muted md:flex-1">{TAGLINE}</span>
        <BuildYours />
      </span>
    </a>
  )
}
