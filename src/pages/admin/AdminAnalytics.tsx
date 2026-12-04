import { useEffect, useState } from 'react'
import { AdminNav, Footer } from '../../components/SiteChrome'
import { FormBanner } from '../../components/forms'
import { PageHeaderBand, cx } from '../../components/ui'
import { fetchAnalytics, type AnalyticsSummary } from '../../lib/analytics'

const RANGES = [7, 30, 90] as const

const PAGE_NAMES: Record<string, string> = {
  '/': 'Home',
  '/register': 'Register',
  '/gallery': 'Gallery',
  '/profile': 'Profile',
  '/login': 'Login',
}
const pageName = (path: string) => PAGE_NAMES[path] ?? path
const DEVICE_NAMES = { mobile: 'Phone', tablet: 'Tablet', desktop: 'Desktop' } as const

const shortDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/** Visitors per day as bars, with the busiest day's count as the scale. */
function DailyChart({ daily }: { daily: AnalyticsSummary['daily'] }) {
  const max = Math.max(1, ...daily.map((d) => d.visitors))
  const every = Math.ceil(daily.length / 7) // about seven date labels, whatever the range
  return (
    <div>
      <div className="flex h-48 items-end gap-[3px] border-b border-line" role="img" aria-label="Visitors per day">
        {daily.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 items-end" title={`${shortDay(d.day)}: ${d.visitors} visitors, ${d.views} page views`}>
            <div className="w-full rounded-t-sm bg-ink/80 transition-colors group-hover:bg-ink" style={{ height: `${(d.visitors / max) * 100}%`, minHeight: d.visitors ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-[3px] text-[10px] text-faint">
        {daily.map((d, i) => (
          // Labels may be wider than their bar: let them run on over the empty neighbours.
          <span key={d.day} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {i % every === 0 ? shortDay(d.day) : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

/** A ranked list with a bar behind each row, for pages / devices / sources. */
function RankList({ title, rows }: { title: string; rows: { label: string; value: number; extra?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="rounded-xl border border-line p-5 md:p-6">
      <p className="eyebrow mb-4">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-faint">No visits yet.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.label} className="relative overflow-hidden rounded-md px-3 py-2 text-sm">
              <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-band" style={{ width: `${(r.value / max) * 100}%` }} />
              <span className="relative flex items-center justify-between gap-3">
                <span className="truncate">{r.label}</span>
                <span className="shrink-0 font-display font-semibold">
                  {r.value}
                  {r.extra && <span className="ml-1.5 font-sans text-xs font-light text-faint">{r.extra}</span>}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Admin → Analytics: how many people visit the site. Only admins can load it (database-enforced). */
export default function AdminAnalytics() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const [data, setData] = useState<AnalyticsSummary | null | undefined>(undefined)

  useEffect(() => {
    let live = true
    setData(undefined)
    fetchAnalytics(days).then((d) => live && setData(d))
    return () => {
      live = false
    }
  }, [days])

  const perVisitor = data && data.visitors ? (data.views / data.visitors).toFixed(1) : '0'

  return (
    <>
      <AdminNav />
      <main>
        <PageHeaderBand
          eyebrow="Admin · 7AM Run Club"
          title="Analytics"
          description="How many people visit the site. Anonymous — no names or emails — and your own admin visits aren't counted."
        />
        <section className="bg-band pb-28">
          <div className="container-site">
            <div className="rounded-2xl bg-page p-5 md:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="eyebrow">Last {days} days</p>
                <div className="flex gap-2" role="group" aria-label="Range">
                  {RANGES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setDays(r)}
                      aria-pressed={days === r}
                      className={cx('h-9 rounded-full border px-4 text-sm', days === r ? 'border-ink bg-ink text-page' : 'border-line hover:border-ink')}
                    >
                      {r} days
                    </button>
                  ))}
                </div>
              </div>

              {data === null && (
                <div className="mt-6">
                  <FormBanner>Couldn't load analytics. If you've just set this up, run the page_views SQL in Supabase, then reload.</FormBanner>
                </div>
              )}

              {data === undefined && <p className="py-16 text-center text-sm text-muted">Loading visits…</p>}

              {data && (
                <>
                  <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6">
                    {[
                      ['Visitors', data.visitors, `last ${days} days`],
                      ['Page views', data.views, `${perVisitor} per visitor`],
                      ['Visitors today', data.today_visitors, `${data.today_views} page views`],
                      ['All-time visitors', data.all_time_visitors, 'since tracking began'],
                    ].map(([label, n, sub]) => (
                      <div key={label} className="rounded-xl border border-line p-5">
                        <p className="font-display text-[40px] font-semibold leading-none">{n}</p>
                        <p className="mt-2 text-xs uppercase tracking-[0.15em] text-faint">{label}</p>
                        <p className="mt-1 text-xs text-faint">{sub}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-8 rounded-xl border border-line p-5 md:p-6">
                    <p className="eyebrow mb-4">Visitors per day</p>
                    <DailyChart daily={data.daily} />
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <RankList
                      title="Top pages"
                      rows={data.pages.map((p) => ({ label: pageName(p.path), value: p.views, extra: `${p.visitors} visitors` }))}
                    />
                    <RankList title="Devices" rows={data.devices.map((d) => ({ label: DEVICE_NAMES[d.device], value: d.visitors, extra: 'visitors' }))} />
                    <RankList
                      title="Where visitors came from"
                      rows={data.sources.map((s) => ({ label: s.source === 'Direct' ? 'Direct / shared link' : s.source, value: s.visitors, extra: 'visitors' }))}
                    />
                  </div>

                  {/* Approximate, from each visitor's internet connection (city · state · country). */}
                  <div className="mt-6">
                    <RankList
                      title="Where visitors are"
                      rows={(data.locations ?? []).map((l) => ({
                        label:
                          [l.city, l.region !== l.city ? l.region : null, l.country && l.country !== 'India' ? l.country : null].filter(Boolean).join(', ') ||
                          l.country ||
                          'Unknown',
                        value: l.visitors,
                        extra: 'visitors',
                      }))}
                    />
                    <p className="mt-2 text-xs text-faint">
                      Approximate: on mobile data a visitor may show up in their network's nearest big city.
                      {data.located_visitors !== undefined && data.visitors > data.located_visitors &&
                        ` ${data.visitors - data.located_visitors} of ${data.visitors} visitors have no location (earlier visits, or the lookup was blocked).`}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
