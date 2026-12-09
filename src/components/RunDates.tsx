import { Link } from 'react-router'
import type { EventSummary } from '../data/site'
import { cx } from './ui'

/** Runs grouped by date, soonest first: one tab per day that has a run. */
export function runDays(runs: EventSummary[]) {
  const days = new Map<string, EventSummary[]>()
  for (const r of runs) days.set(r.date, [...(days.get(r.date) ?? []), r])
  return [...days].map(([date, list]) => ({ date, runs: list }))
}

const parts = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`)
  return {
    weekday: d.toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase(),
    day: d.getDate(),
    month: d.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase(),
  }
}

/**
 * A row of date tabs (weekday, day, month), the chosen one filled with a small pointer under it.
 * Each tab either calls onPick (Home) or links somewhere (Register's ?run=). Scrolls sideways
 * on phones when there are many.
 */
export function RunDateStrip({
  days,
  selected,
  onPick,
  hrefOf,
  className,
}: {
  days: { date: string; runs: EventSummary[] }[]
  selected: string
  onPick?: (date: string) => void
  hrefOf?: (date: string) => string
  className?: string
}) {
  return (
    <div role="tablist" aria-label="Run dates" className={cx('-mx-1 flex gap-2 overflow-x-auto px-1 pb-3', className)}>
      {days.map(({ date, runs }) => {
        const p = parts(date)
        const on = date === selected
        // A day whose every run is closed or sold out is still shown, just quieter.
        const shut = runs.every((r) => r.registrationOpen === false || r.full)
        const inner = (
          <>
            <span className={cx('text-[11px] font-medium tracking-[0.14em]', on ? 'text-page/70' : 'text-faint')}>{p.weekday}</span>
            <span className="font-display text-[26px] font-semibold leading-none">{p.day}</span>
            <span className={cx('text-[11px] tracking-[0.14em]', on ? 'text-page/70' : 'text-faint')}>{p.month}</span>
            {on && (
              <span aria-hidden="true" className="absolute -bottom-[7px] left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-ink" />
            )}
          </>
        )
        const cls = cx(
          'relative flex w-[72px] shrink-0 flex-col items-center gap-1.5 rounded-xl py-3 transition-colors',
          on ? 'bg-ink text-page' : 'border border-line text-ink hover:bg-band',
          !on && shut && 'opacity-60',
        )
        return hrefOf ? (
          <Link key={date} role="tab" aria-selected={on} to={hrefOf(date)} replace className={cls}>
            {inner}
          </Link>
        ) : (
          <button key={date} type="button" role="tab" aria-selected={on} onClick={() => onPick?.(date)} className={cls}>
            {inner}
          </button>
        )
      })}
    </div>
  )
}
