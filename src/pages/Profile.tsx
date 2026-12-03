import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ProfileDialog, initialsOf } from '../components/ProfileDialog'
import { Footer, Nav } from '../components/SiteChrome'
import { Button, ButtonLink, Reveal, cx } from '../components/ui'
import { batchLabel, formatLongDate, formatPhone, type Status } from '../data/site'
import { signOut } from '../lib/auth'
import { useMyRegistrations } from '../lib/events'
import { useCountUp, useInView } from '../lib/hooks'
import { ageFrom, useProfileExtras } from '../lib/profile'
import { reloadSession, useSession } from '../lib/session'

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
  const [editing, setEditing] = useState(false)
  const { ref: statsRef, inView } = useInView<HTMLDivElement>()
  const registrations = useMyRegistrations(session?.uid) // undefined while loading
  const { extras, reload } = useProfileExtras(session?.uid)

  if (!session) return null
  const initials = initialsOf(session.name)
  const age = extras?.dob ? ageFrom(extras.dob) : session.age
  const mine = registrations ?? []
  const live = mine.filter((r) => r.status !== 'rejected')
  const today = new Date()
  const completed = mine.filter((r) => r.status === 'verified' && new Date(`${r.date}T00:00:00`) < today)
  const eventKm = completed.reduce((sum, r) => sum + r.km, 0)
  const runsDone = completed.length
  // The one saved on the profile, else from the latest registration; a new runner may have neither.
  const lastEmergency = extras?.emergencyContact ?? mine[0]?.emergencyContact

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
            {/* Photo uploaded in Edit profile, else the runner's Google photo. */}
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-line">
              {extras?.avatarUrl ? (
                <img src={extras.avatarUrl} alt={`${session.name}'s profile photo`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              ) : (
                <span className="font-display text-[28px] font-semibold text-muted">{initials}</span>
              )}
            </div>
            <div className="flex-1">
              <p className="eyebrow">02 · Details</p>
              <h2 className="mt-2 text-[30px] font-light">{session.name}</h2>
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-[15px] text-muted">
                <div><dt className="inline text-faint">Age </dt><dd className="inline">{age}</dd></div>
                {extras?.dob && (
                  <div><dt className="inline text-faint">Born </dt><dd className="inline">{formatLongDate(extras.dob)}</dd></div>
                )}
                {extras?.location && (
                  <div><dt className="inline text-faint">Location </dt><dd className="inline">{extras.location}</dd></div>
                )}
                <div><dt className="inline text-faint">Phone </dt><dd className="inline">+91 {formatPhone(session.phone)}</dd></div>
                <div><dt className="inline text-faint">Email </dt><dd className="inline">{session.email}</dd></div>
                {lastEmergency && (
                  <div><dt className="inline text-faint">Emergency </dt><dd className="inline">+91 {formatPhone(lastEmergency)}</dd></div>
                )}
              </dl>
            </div>
            <Button variant="outline" disabled={!extras} onClick={() => setEditing(true)}>
              Edit profile
            </Button>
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
              {registrations === undefined ? (
                <p className="mt-6 text-[15px] text-faint">Loading your registrations…</p>
              ) : live.length === 0 ? (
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
                    {mine.map((r) => (
                      <tr key={r.id}>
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
      {editing && extras && (
        <ProfileDialog
          mode="edit"
          session={session}
          extras={extras}
          onClose={() => setEditing(false)}
          onSaved={(keepOpen) => {
            if (!keepOpen) setEditing(false)
            reload()
            reloadSession() // name, phone and age live on the session
          }}
        />
      )}
    </>
  )
}
