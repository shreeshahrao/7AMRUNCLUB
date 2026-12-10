import { createPortal } from 'react-dom'
import { useEffect, useMemo, useState } from 'react'
import { NO_FILTER, RunnerFilterBar, firstRunLabel, matches, type RunnerFilter } from '../../components/RunnerFilters'
import { AdminNav, Footer } from '../../components/SiteChrome'
import { FormBanner } from '../../components/forms'
import { Button, PageHeaderBand, cx } from '../../components/ui'
import { formatLongDate, formatPhone } from '../../data/site'
import { genderLabel } from '../../lib/profile'
import { deleteRunner, fetchAdmins, fetchRunners, type AdminRow, type RunnerRow } from '../../lib/registrations'
import { useSession } from '../../lib/session'

/** "Delete this runner?" Says exactly what goes, since it can't be undone. */
function ConfirmDeleteRunner({ runner, onClose, onDeleted }: { runner: RunnerRow; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="delete-runner-title" className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-night/70 p-4 md:items-center" onClick={() => !busy && onClose()}>
      <div className="my-auto w-full max-w-[460px] animate-rise rounded-2xl bg-page p-6 md:p-8" onClick={(e) => e.stopPropagation()}>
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
    </div>,
    document.body,
  )
}

/**
 * Who can get into the admin pages: the club's own account, then the sub-admins. The list
 * comes from the accounts themselves, so an admin added in the SQL editor shows up here as
 * soon as they have signed in once (migration 20261205100000_admin_emails).
 */
function AdminTeam() {
  const [admins, setAdmins] = useState<AdminRow[] | undefined>(undefined)
  const [error, setError] = useState('')
  const me = useSession()?.uid

  useEffect(() => {
    fetchAdmins().then((rows) => {
      if (rows === null) setError("Couldn't load the admin team. Check your internet and try again.")
      setAdmins(rows ?? [])
    })
  }, [])

  return (
    <div className="mb-6 rounded-2xl bg-page p-5 md:p-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[22px] font-light leading-tight">Admin team</h2>
        {admins && <p className="text-xs text-faint">{admins.length === 1 ? '1 admin' : `${admins.length} admins`}</p>}
      </div>
      <p className="mt-1 text-sm text-faint">Everyone who can open these pages. Admins are added in Supabase, not here.</p>

      {error && (
        <div className="mt-5">
          <FormBanner>{error}</FormBanner>
        </div>
      )}

      {admins === undefined ? (
        <p className="py-8 text-center text-sm text-muted">Loading admins…</p>
      ) : (
        <ul className="mt-5 divide-y divide-line">
          {admins.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-line font-display text-xs font-semibold text-muted">
                {a.avatar ? <img src={a.avatar} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : initialsOf(a.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate capitalize">{a.name}</span>
                  <span
                    className={cx(
                      'rounded-full px-2.5 py-0.5 text-[11px] uppercase tracking-[0.12em]',
                      a.main ? 'bg-ink text-page' : 'border border-line text-muted',
                    )}
                  >
                    {a.main ? 'Main admin' : 'Sub-admin'}
                  </span>
                  {a.id === me && <span className="text-xs text-faint">You</span>}
                </span>
                <span className="mt-0.5 block truncate text-xs text-faint">{a.email}</span>
              </span>
              <span className="text-sm text-muted">
                {a.phone ? (
                  <a href={`tel:+91${a.phone}`} className="underline-offset-4 hover:underline">
                    {formatPhone(a.phone)}
                  </a>
                ) : (
                  '—'
                )}
              </span>
              <span className="w-full text-xs text-faint sm:w-auto sm:text-sm">Since {formatLongDate(a.joined.slice(0, 10))}</span>
            </li>
          ))}
        </ul>
      )}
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
        <PageHeaderBand
          eyebrow="Admin · 7AM Run Club"
          title="Runners"
          description="The admin team, and everyone who has signed in. Filter runners by age, gender and first run with 7AM."
        />
        <section className="bg-band pb-28">
          <div className="container-site">
            <AdminTeam />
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
