import { GENDERS, type Gender } from '../lib/profile'

// Age, gender and "first run with 7AM" filters, shared by Admin → Registrations
// and Admin → Runners.

export const AGE_BANDS = [
  { key: 'all', label: 'All ages' },
  { key: '16-19', label: '16–19', min: 16, max: 19 },
  { key: '20-29', label: '20–29', min: 20, max: 29 },
  { key: '30-39', label: '30–39', min: 30, max: 39 },
  { key: '40-49', label: '40–49', min: 40, max: 49 },
  { key: '50+', label: '50+', min: 50, max: 200 },
  { key: 'none', label: 'Age not set' },
] as const

export type FirstRun = 'first' | 'returning' | 'unknown'

export interface RunnerFilter {
  age: (typeof AGE_BANDS)[number]['key']
  gender: 'all' | Gender | 'none'
  firstRun: 'all' | FirstRun
}

export const NO_FILTER: RunnerFilter = { age: 'all', gender: 'all', firstRun: 'all' }

export const firstRunLabel: Record<FirstRun, string> = {
  first: 'First time run',
  returning: 'Ran before',
  unknown: '—',
}

export function matches(f: RunnerFilter, r: { age: number | null; gender: Gender | null; firstRun: FirstRun }) {
  const band = AGE_BANDS.find((b) => b.key === f.age)
  const ageOk =
    f.age === 'all' || (f.age === 'none' ? !r.age : !!r.age && !!band && 'min' in band && r.age >= band.min && r.age <= band.max)
  const genderOk = f.gender === 'all' || (f.gender === 'none' ? !r.gender : r.gender === f.gender)
  const firstOk = f.firstRun === 'all' || r.firstRun === f.firstRun
  return ageOk && genderOk && firstOk
}

const selectClass =
  'h-12 w-full cursor-pointer rounded-lg bg-band px-4 text-sm font-normal outline-none focus:ring-2 focus:ring-ink/60 sm:w-auto'

export function RunnerFilterBar({ value, onChange }: { value: RunnerFilter; onChange: (f: RunnerFilter) => void }) {
  const active = value.age !== 'all' || value.gender !== 'all' || value.firstRun !== 'all'
  return (
    <div className="flex flex-wrap items-center gap-3">
      <select aria-label="Filter by age" className={selectClass} value={value.age} onChange={(e) => onChange({ ...value, age: e.target.value as RunnerFilter['age'] })}>
        {AGE_BANDS.map((b) => (
          <option key={b.key} value={b.key}>
            {b.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Filter by gender"
        className={selectClass}
        value={value.gender}
        onChange={(e) => onChange({ ...value, gender: e.target.value as RunnerFilter['gender'] })}
      >
        <option value="all">All genders</option>
        {GENDERS.map((g) => (
          <option key={g.value} value={g.value}>
            {g.label}
          </option>
        ))}
        <option value="none">Gender not set</option>
      </select>
      <select
        aria-label="Filter by first run with 7AM"
        className={selectClass}
        value={value.firstRun}
        onChange={(e) => onChange({ ...value, firstRun: e.target.value as RunnerFilter['firstRun'] })}
      >
        {/* Just the two choices; the hidden default shows everyone ("Clear filters" goes back to it). */}
        <option value="all" hidden>
          First time / Ran before
        </option>
        <option value="first">First time run</option>
        <option value="returning">Ran before</option>
      </select>
      {active && (
        <button type="button" onClick={() => onChange(NO_FILTER)} className="text-sm underline underline-offset-4">
          Clear filters
        </button>
      )}
    </div>
  )
}
