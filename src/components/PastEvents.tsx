import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { kmLabel } from '../data/site'
import type { MyRegistration } from '../lib/events'
import { cx } from './ui'

const clock = (hhmm: string) => new Date(`2000-01-01T${hhmm}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const monthOf = (iso: string) => iso.slice(0, 7) // "2026-12"
const monthLabel = (ym: string) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

export type Outcome =
  | { kind: 'ran'; at: string }
  | { kind: 'missed' }
  | { kind: 'done' }
  | { kind: 'unconfirmed' }
  | { kind: 'rejected' }

/**
 * How a finished run went for this runner. "Missed" only where attendance was really taken at
 * that run (a paid run an admin scanned QRs at) and they weren't checked in; otherwise a run
 * with a confirmed spot just reads "Registered", since we can't tell.
 */
export function outcomeOf(r: MyRegistration, attendanceTaken: Set<string>): Outcome {
  if (r.attendedAt) return { kind: 'ran', at: r.attendedAt }
  if (r.status === 'rejected') return { kind: 'rejected' }
  if (r.status === 'pending' && r.feeInr > 0) return { kind: 'unconfirmed' }
  if (r.status === 'verified' && r.feeInr > 0 && attendanceTaken.has(r.eventId)) return { kind: 'missed' }
  return { kind: 'done' }
}

/**
 * Profile → Past events: the runner's finished runs, one month at a time (‹ December 2026 ›),
 * newest first within the month. Each run says how it went; a missed run gets a nudge to the next.
 */
export function PastEvents({ runs, attendanceTaken }: { runs: MyRegistration[]; attendanceTaken: Set<string> }) {
  // Months that have a finished run, newest first.
  const months = useMemo(() => [...new Set(runs.map((r) => monthOf(r.date)))].sort().reverse(), [runs])
  const [i, setI] = useState(0)
  const at = Math.min(i, Math.max(0, months.length - 1))
  const month = months[at]
  const shown = runs.filter((r) => monthOf(r.date) === month).sort((a, b) => b.date.localeCompare(a.date) || b.startTime.localeCompare(a.startTime))

  return (
    <div className="rounded-2xl bg-page p-5 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="eyebrow">04 · Past events</p>
        {months.length > 0 && (
          <div className="flex items-center gap-2" aria-label="Month">
            <MonthButton dir="prev" disabled={at >= months.length - 1} onClick={() => setI(at + 1)} />
            <p className="min-w-[150px] text-center font-display text-[17px] font-semibold" aria-live="polite">
              {monthLabel(month)}
            </p>
            <MonthButton dir="next" disabled={at === 0} onClick={() => setI(at - 1)} />
          </div>
        )}
      </div>

      {months.length === 0 ? (
        <p className="mt-6 text-[15px] text-muted">Runs you've registered for show up here once they're done.</p>
      ) : (
        // flex gap, not space-y-*: the live (SketchXFlow) build turns space-y-* into an invalid rule.
        <ul className="mt-6 flex flex-col gap-3">
          {shown.map((r) => (
            <PastRun key={r.id} r={r} outcome={outcomeOf(r, attendanceTaken)} />
          ))}
        </ul>
      )}
    </div>
  )
}

function MonthButton({ dir, disabled, onClick }: { dir: 'prev' | 'next'; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === 'prev' ? 'Earlier month' : 'Later month'}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-line transition-colors hover:bg-band disabled:opacity-30 disabled:hover:bg-transparent"
    >
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className={dir === 'prev' ? 'rotate-180' : ''}>
        <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

function PastRun({ r, outcome }: { r: MyRegistration; outcome: Outcome }) {
  const d = new Date(`${r.date}T00:00:00`)
  const badge = {
    ran: { text: '✓ You ran', cls: 'bg-ink text-page' },
    missed: { text: 'Missed', cls: 'border border-[#dc2626]/50 text-[#dc2626]' },
    done: { text: 'Registered', cls: 'border border-line text-muted' },
    unconfirmed: { text: 'Payment not confirmed', cls: 'border border-line text-muted' },
    rejected: { text: 'Payment not accepted', cls: 'border border-line text-muted' },
  }[outcome.kind]
  return (
    <li className={cx('rounded-xl border p-4 md:p-5', outcome.kind === 'missed' ? 'border-[#dc2626]/30 bg-[#dc2626]/[0.04]' : 'border-line')}>
      <div className="flex items-center gap-4">
        <div className="flex w-14 shrink-0 flex-col items-center rounded-lg bg-band py-2">
          <span className="text-[10px] font-medium tracking-[0.14em] text-faint">
            {d.toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase()}
          </span>
          <span className="font-display text-[22px] font-semibold leading-tight">{d.getDate()}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-medium">{r.event}</p>
          <p className="mt-0.5 truncate text-sm text-muted">
            {clock(r.startTime)}
            {r.meetingPoint && ` · ${r.meetingPoint}`} · {kmLabel(r.km, r.warmup)}
          </p>
        </div>
        <span className={cx('hidden shrink-0 rounded-full px-3 py-1 text-xs font-medium sm:inline-flex', badge.cls)}>{badge.text}</span>
      </div>
      <span className={cx('mt-3 inline-flex rounded-full px-3 py-1 text-xs font-medium sm:hidden', badge.cls)}>{badge.text}</span>
      {outcome.kind === 'ran' && (
        <p className="mt-3 text-sm text-muted">
          Checked in at {new Date(outcome.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}. Great run!
        </p>
      )}
      {outcome.kind === 'missed' && (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-medium">You missed out!</span>{' '}
            <span className="text-muted">The crew hit the start line without you. Don't miss the next one.</span>
          </p>
          <Link to="/#upcoming" className="shrink-0 text-sm font-medium underline underline-offset-4">
            See upcoming runs →
          </Link>
        </div>
      )}
    </li>
  )
}
