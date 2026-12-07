import { useEffect, useMemo, useState } from 'react'
import { NO_FILTER, RunnerFilterBar, firstRunLabel, matches, type RunnerFilter } from '../../components/RunnerFilters'
import { AdminNav, Footer } from '../../components/SiteChrome'
import { FormBanner } from '../../components/forms'
import { Button, PageHeaderBand } from '../../components/ui'
import { formatLongDate, formatPhone } from '../../data/site'
import { genderLabel } from '../../lib/profile'
import { deleteRunner, fetchRunners, type RunnerRow } from '../../lib/registrations'

/** "Delete this runner?" Says exactly what goes, since it can't be undone. */
function ConfirmDeleteRunner({ runner, onClose, onDeleted }: { runner: RunnerRow; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="delete-runner-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-night/70 p-4" onClick={() => !busy && onClose()}>
      <div className="w-full max-w-[460px] animate-rise rounded-2xl bg-page p-6 md:p-8" onClick={(e) => e.stopPropagation()}>
        <p className="eyebrow text-faint">Delete runner</p>
        <h2 id="delete-runner-title" className="mt-2 text-[26px] font-light capitalize leading-tight">
          {runner.name}
        </h2>
        <p className="mt-1 text-sm text-faint">{runner.email}</p>
        <ul className="mt-5 list-disc space-y-1.5 pl-5 text-[15px] text-muted">
          <li>Their profile is removed.</li>
          <li>
            {runner.runs === 1 ? 'Their 1 registration is' : runner.runs ? `All ${runner.runs} of their registrations are` : 'Any registrations are'} deleted,
            with the payment screenshots.
          </li>
          <li>If they sign in with Google again, they start as a new runner.</li>
        </ul>
        <p className="mt-4 text-sm font-medium text-ink">This can't be undone.</p>
        {error && <p role="alert" className="mt-3 text-sm text-[#dc2626]">! {error}</p>}
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setError('')
              const failed = await deleteRunner(runner.id)
              if (failed) {
                setBusy(false)
                return setError(failed)
              }
              onDeleted()
            }}
            className="h-12 flex-1 rounded-lg bg-[#dc2626] px-6 text-[15px] font-medium text-white transition-colors hover:bg-[#b91c1c] disabled:opacity-60"
          >
            {busy ? 'Deleting…' : 'Delete runner'}
          </button>
          <Button variant="outline" disabled={busy} onClick={onClose} className="h-12">
            Cancel
          </Button>
        </div>
      </div>
    </div>
  )
}

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

/** Everyone who has signed in, filterable by age, gender and first run with 7AM. */
export default function AdminRunners() {
  const [runners, setRunners] = useState<RunnerRow[] | undefined>(undefined)
  const [error, setError] = useState('')
  const [rf, setRf] = useState<RunnerFilter>(NO_FILTER)
  const [q, setQ] = useState('')
  const [deleting, setDeleting] = useState<RunnerRow | null>(null)

  useEffect(() => {
    fetchRunners().then((rows) => {
      if (rows === null) setError("Couldn't load runners. Check your internet and try again.")
      setRunners(rows ?? [])
    })
  }, [])

  const all = useMemo(() => runners ?? [], [runners])
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    return all.filter(
      (r) =>
        matches(rf, r) &&
        (!term ||
          r.name.toLowerCase().includes(term) ||
          r.email.toLowerCase().includes(term) ||
          (r.location ?? '').toLowerCase().includes(term) ||
          (digits.length > 2 && (r.phone ?? '').includes(digits))),
    )
  }, [all, rf, q])

  const counts = {
    total: all.length,
    first: all.filter((r) => r.firstRun === 'first').length,
    returning: all.filter((r) => r.firstRun === 'returning').length,
    women: all.filter((r) => r.gender === 'female').length,
  }

  function exportCsv() {
    const head = ['Name', 'Age', 'Gender', 'Location', 'Phone', 'Email', 'Runs registered', 'First run with 7AM', 'Joined']
    const lines = shown.map((r) => [
      r.name,
      r.age ?? '',
      genderLabel(r.gender) ?? '',
      r.location ?? '',
      r.phone ? `+91${r.phone}` : '',
      r.email,
      r.runs,
      r.firstRun === 'unknown' ? '' : r.firstRun === 'first' ? 'Yes' : 'No',
      formatLongDate(r.joined.slice(0, 10)),
    ])
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = 'runners.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      <AdminNav />
      <main>
        <PageHeaderBand eyebrow="Admin · 7AM Run Club" title="Runners" description="Everyone who has signed in. Filter by age, gender and first run with 7AM." />
        <section className="bg-band pb-28">
          <div className="container-site">
            {/* On phones, the table scrolls sideways inside the card instead of widening the page. */}
            <div className="rounded-2xl bg-page p-5 md:p-10 max-md:[&_table]:block max-md:[&_table]:overflow-x-auto max-md:[&_table]:whitespace-nowrap">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6">
                {[
                  ['Runners', counts.total],
                  ['First run with 7AM', counts.first],
                  ['Ran with 7AM before', counts.returning],
                  ['Women', counts.women],
                ].map(([label, n]) => (
                  <div key={label} className="rounded-xl border border-line p-5">
                    <p className="font-display text-[40px] font-semibold leading-none">{n}</p>
                    <p className="mt-2 text-xs uppercase tracking-[0.15em] text-faint">{label}</p>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  placeholder="Search name, email, phone or place"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="h-12 w-full rounded-lg bg-band px-4 text-sm font-normal outline-none focus:ring-2 focus:ring-ink/60 sm:w-72"
                />
                <RunnerFilterBar value={rf} onChange={setRf} />
                <Button variant="outline" onClick={exportCsv} disabled={!shown.length} className="h-12 sm:ml-auto">
                  Export CSV
                </Button>
              </div>

              {error && (
                <div className="mt-6">
                  <FormBanner>{error}</FormBanner>
                </div>
              )}

              {runners === undefined ? (
                <p className="py-10 text-center text-sm text-muted">Loading runners…</p>
              ) : (
                <>
                  <p className="mt-6 text-xs text-faint">
                    Showing {shown.length} of {all.length}
                  </p>
                  <table className="mt-3 w-full text-left text-sm">
                    <thead className="sticky top-20 bg-page">
                      <tr className="border-b border-ink text-xs uppercase tracking-[0.12em] text-faint">
                        {['Runner', 'Age', 'Gender', 'Location', 'Phone', 'Runs', 'First run', 'Joined', ''].map((h) => (
                          <th key={h} className="py-3 font-normal">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {shown.map((r) => (
                        <tr key={r.id} className="transition-colors hover:bg-band">
                          <td className="py-3">
                            <span className="flex items-center gap-3">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-line font-display text-xs font-semibold text-muted">
                                {r.avatar ? (
                                  <img src={r.avatar} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                                ) : (
                                  initialsOf(r.name)
                                )}
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate capitalize">{r.name}</span>
                                <span className="block truncate text-xs text-faint">{r.email}</span>
                              </span>
                            </span>
                          </td>
                          <td className="py-3">{r.age ?? '—'}</td>
                          <td className="py-3">{genderLabel(r.gender) ?? '—'}</td>
                          <td className="py-3">{r.location ?? '—'}</td>
                          <td className="py-3">
                            {r.phone ? (
                              <a href={`tel:+91${r.phone}`} className="underline-offset-4 hover:underline">
                                {formatPhone(r.phone)}
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 font-display font-semibold">{r.runs}</td>
                          <td className="py-3">{firstRunLabel[r.firstRun]}</td>
                          <td className="py-3 text-muted">{formatLongDate(r.joined.slice(0, 10))}</td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setDeleting(r)}
                              aria-label={`Delete ${r.name}`}
                              title="Delete runner"
                              className="h-8 rounded-full border border-line px-3 text-xs text-muted transition-colors hover:border-[#dc2626] hover:text-[#dc2626]"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {all.length > 0 && shown.length === 0 && <p className="py-10 text-center text-sm text-muted">No runners match these filters.</p>}
                  {all.length === 0 && !error && <p className="py-10 text-center text-sm text-muted">No runners have signed in yet.</p>}
                </>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
      {deleting && (
        <ConfirmDeleteRunner
          runner={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setRunners((rs) => rs?.filter((r) => r.id !== deleting.id))
            setDeleting(null)
          }}
        />
      )}
    </>
  )
}
