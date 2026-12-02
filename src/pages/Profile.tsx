import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Footer, Nav } from '../components/SiteChrome'
import { Button, ButtonLink, Reveal, cx } from '../components/ui'
import { batchLabel, formatLongDate, formatPhone, myRegistrations, type Status } from '../data/site'
import { signOut } from '../lib/auth'
import { useCountUp, useInView } from '../lib/hooks'
import { useSession } from '../lib/session'

const today = new Date('2026-12-02T00:00:00')

export function StatusChip({ status }: { status: Status }) {
  return (
    <span
      className={cx(
        'inline-flex rounded-full border px-3 py-1 text-xs font-normal capitalize',
        status === 'verified' && 'border-ink bg-ink text-page',
        status === 'pending' && 'border-ink text-ink',
        status === 'rejected' && 'border-band bg-band text-muted',
      )}
    >
      {status}
    </span>
  )
}

function StatTile({ label, value, decimals = 0, suffix = '', start, action }: { label: string; value: number | null; decimals?: number; suffix?: string; start: boolean; action?: React.ReactNode }) {
  const n = useCountUp(Math.round((value ?? 0) * 10 ** decimals), start)
  return (
    <div className="rounded-xl border border-line bg-page p-6">
      <p className="font-display text-[40px] font-semibold leading-none">
        {value === null ? '—' : `${(n / 10 ** decimals).toFixed(decimals)}${suffix}`}
      </p>
      <p className="mt-3 text-xs uppercase tracking-[0.15em] text-faint">{label}</p>
      {action}
    </div>
  )
}

export default function Profile() {
  const session = useSession()
  const navigate = useNavigate()
  const [avatar, setAvatar] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const { ref: statsRef, inView } = useInView<HTMLDivElement>()

  useEffect(() => () => {
    if (avatar) URL.revokeObjectURL(avatar)
  }, [avatar])

  if (!session) return null
  const initials = session.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const live = myRegistrations.filter((r) => r.status !== 'rejected')
  const eventKm = myRegistrations
    .filter((r) => r.status === 'verified' && new Date(r.date) < today)
    .reduce((sum, r) => sum + r.km, 0)
  const runsDone = myRegistrations.filter((r) => r.status === 'verified' && new Date(r.date) < today).length
  const lastEmergency = '9123456789'

  return (
    <>
      <Nav />
      <main>
        {/* Approved-design header: dossier eyebrow, km stat, giant ghost "KM". */}
        <section className="relative overflow-hidden bg-band pb-16 pt-[152px]">
          <p aria-hidden="true" className="pointer-events-none absolute -bottom-10 right-[4%] font-display text-[256px] font-semibold leading-none text-[#707070]/[0.14]">
            KM
          </p>
          <div className="container-site relative flex items-end justify-between">
            <div className="animate-rise">
              <p className="eyebrow">01 · Runner Dossier</p>
              <h1 className="mt-4 text-[60px] font-light leading-none tracking-[-0.025em]">User Profile</h1>
            </div>
            <div className="mr-[18%] animate-rise rounded-xl bg-page px-8 py-5 [animation-delay:100ms]">
              <p className="font-display text-[60px] font-semibold leading-none">{eventKm}</p>
              <p className="mt-2 text-xs uppercase tracking-[0.15em] text-faint">km · club runs</p>
            </div>
          </div>
        </section>

        {/* 02 · Details */}
        <section className="bg-page py-16">
          <div className="container-site flex items-center gap-8">
            <button
              type="button"
              onClick={() => file.current?.click()}
              className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-full bg-line"
              aria-label="Add photo"
            >
              {avatar ? (
                <img src={avatar} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="font-display text-[28px] font-semibold text-muted">{initials}</span>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-ink/60 text-xs text-page opacity-0 transition-opacity group-hover:opacity-100">
                Add photo
              </span>
            </button>
            <input
              ref={file}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) setAvatar(URL.createObjectURL(f))
              }}
            />
            <div className="flex-1">
              <p className="eyebrow">02 · Details</p>
              <h2 className="mt-2 text-[30px] font-light">{session.name}</h2>
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-[15px] text-muted">
                <div><dt className="inline text-faint">Age </dt><dd className="inline">{session.age}</dd></div>
                <div><dt className="inline text-faint">Phone </dt><dd className="inline">+91 {formatPhone(session.phone)}</dd></div>
                <div><dt className="inline text-faint">Email </dt><dd className="inline">{session.email}</dd></div>
                <div><dt className="inline text-faint">Emergency </dt><dd className="inline">+91 {formatPhone(lastEmergency)}</dd></div>
              </dl>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                signOut()
                navigate('/')
              }}
            >
              Log out
            </Button>
          </div>

          <div ref={statsRef} className="container-site mt-12 grid grid-cols-3 gap-6">
            <StatTile label="Events registered" value={live.length} start={inView} />
            <StatTile label="Runs completed" value={runsDone} start={inView} />
            <StatTile label="Total km · verified runs" value={eventKm} suffix=" km" start={inView} />
          </div>
        </section>

        {/* 03 · My registrations */}
        <section className="bg-band py-24">
          <div className="container-site grid grid-cols-12 gap-6">
            <Reveal className="col-span-12 rounded-2xl bg-page p-8">
              <p className="eyebrow">03 · My registrations</p>
              {live.length === 0 ? (
                <div className="mt-6">
                  <p className="text-[15px] text-muted">You haven't registered for a run yet.</p>
                  <ButtonLink to="/register" arrow className="mt-5">
                    Register for the next run
                  </ButtonLink>
                </div>
              ) : (
                <table className="mt-5 w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-ink text-xs uppercase tracking-[0.12em] text-faint">
                      <th className="py-3 font-normal">Event</th>
                      <th className="py-3 font-normal">Date</th>
                      <th className="py-3 font-normal">Distance</th>
                      <th className="py-3 text-right font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {myRegistrations.map((r) => (
                      <tr key={r.batch}>
                        <td className="py-4">
                          {r.event} <span className="text-faint">· Batch {batchLabel(r.batch)}</span>
                        </td>
                        <td className="py-4 text-muted">{formatLongDate(r.date)}</td>
                        <td className="py-4 font-display font-semibold">{r.km} KM</td>
                        <td className="py-4 text-right">
                          <StatusChip status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Reveal>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
