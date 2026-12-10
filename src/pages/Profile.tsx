import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { PastEvents, outcomeOf } from '../components/PastEvents'
import { ProfileDialog, initialsOf } from '../components/ProfileDialog'
import { Footer, Nav } from '../components/SiteChrome'
import { SketchXFlowBand } from '../components/SketchXFlowCredit'
import { ButtonLink, Reveal, cx } from '../components/ui'
import { formatLongDate, formatPhone, kmLabel, type Status } from '../data/site'
import { signOut } from '../lib/auth'
import { fetchAttendanceTaken, runIsOver, useMyRegistrations } from '../lib/events'
import { useCountUp, useInView } from '../lib/hooks'
import { ageFrom, genderLabel, useProfileExtras } from '../lib/profile'
import { reloadSession, useSession } from '../lib/session'

/** One labelled detail on the runner card; empty ones nudge towards Edit profile. */
function InfoTile({ label, value, href, className }: { label: string; value: string | null; href?: string; className?: string }) {
  return (
    <div className={cx('min-w-0 rounded-xl bg-band px-5 py-4', className)}>
      <dt className="text-[11px] uppercase tracking-[0.18em] text-faint">{label}</dt>
      {/* title shows the full value on hover when a long email is cut short */}
      <dd className="mt-1.5 truncate text-[17px]" title={value ?? undefined}>
        {value === null ? (
          <span className="text-faint">Add in Edit profile</span>
        ) : href ? (
          <a href={href} className="underline-offset-4 hover:underline">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  )
}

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
  // Finished runs (half an hour past their start) go to Past events; the rest stay in My registrations.
  const past = (registrations ?? []).filter((r) => runIsOver(r.date, r.startTime))
  const pastIds = past.map((r) => r.eventId).join(',')
  const [attendanceTaken, setAttendanceTaken] = useState<Set<string>>(new Set())
  useEffect(() => {
    let live = true
    fetchAttendanceTaken(pastIds ? pastIds.split(',') : []).then((s) => live && setAttendanceTaken(s))
    return () => {
      live = false
    }
  }, [pastIds])

  if (!session) return null
  const initials = initialsOf(session.name)
  const age = extras?.dob ? ageFrom(extras.dob) : session.age
  const mine = registrations ?? []
  const live = mine.filter((r) => r.status !== 'rejected')
  const upcoming = mine.filter((r) => !runIsOver(r.date, r.startTime) && r.status !== 'rejected')
  // Done: checked in, or a verified spot on a run where nobody was marked absent ("missed" doesn't count).
  const completed = past.filter((r) => {
    const o = outcomeOf(r, attendanceTaken).kind
    return o === 'ran' || (o === 'done' && r.status === 'verified')
  })
  const eventKm = completed.reduce((sum, r) => sum + r.km, 0)
  const runsDone = completed.length
  // The one saved on the profile, else from the latest registration; a new runner may have neither.
  const lastEmergency = extras?.emergencyContact ?? mine[0]?.emergencyContact

  return (
    <>
      <Nav />
      <main>
        {/* Approved-design header: dossier eyebrow, km stat, giant ghost "KM". */}
        <section className="relative overflow-hidden bg-band pb-10 pt-28 md:pb-16 md:pt-[152px]">
          <p aria-hidden="true" className="pointer-events-none absolute -bottom-6 right-[4%] font-display text-[140px] font-semibold leading-none text-[#707070]/[0.14] md:-bottom-10 md:text-[256px]">
            KM
          </p>
          <div className="container-site relative flex flex-col items-start gap-6 md:flex-row md:items-end md:justify-between">
            <div className="animate-rise">
              <p className="eyebrow">01 · Runner Dossier</p>
              <h1 className="mt-4 text-[40px] font-light leading-none tracking-[-0.025em] md:text-[60px]">User Profile</h1>
            </div>
            <div className="animate-rise rounded-xl bg-page px-6 py-4 [animation-delay:100ms] md:mr-[18%] md:px-8 md:py-5">
              <p className="font-display text-[44px] font-semibold leading-none md:text-[60px]">{eventKm}</p>
              <p className="mt-2 text-xs uppercase tracking-[0.15em] text-faint">km · club runs</p>
            </div>
          </div>
        </section>

        {/* 02 · Details */}
        <section className="bg-page pt-10 md:pt-16">
          {/* Runner ID card: identity on the dark panel, contact details as tiles. Stacked on phones. */}
          <div className="container-site grid grid-cols-12 gap-6">
            <div className="relative col-span-12 flex flex-col overflow-hidden rounded-2xl bg-night p-6 text-chalk md:col-span-4 md:p-8">
              <span aria-hidden="true" className="pointer-events-none absolute -bottom-8 -right-3 font-display text-[150px] font-semibold leading-none text-chalk/[0.06]">
                7AM
              </span>
              <p className="eyebrow text-chalk/60">02 · Runner card</p>
              {/* Photo uploaded in Edit profile, else the runner's Google photo. */}
              <div className="mt-6 flex h-28 w-28 items-center justify-center overflow-hidden rounded-full bg-chalk/10 ring-4 ring-chalk/15">
                {extras?.avatarUrl ? (
                  <img src={extras.avatarUrl} alt={`${session.name}'s profile photo`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                ) : (
                  <span className="font-display text-[34px] font-semibold text-chalk/70">{initials}</span>
                )}
              </div>
              <h2 className="mt-5 break-words text-[32px] font-light capitalize leading-tight">{session.name}</h2>
              <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-2">
                <p className="font-display leading-none">
                  <span className="text-[52px] font-semibold">{age}</span>
                  <span className="ml-1.5 text-xs uppercase tracking-[0.18em] text-chalk/60">yrs</span>
                </p>
                {extras?.location && (
                  <p className="mb-1.5 flex items-center gap-1.5 text-sm text-chalk/80">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" stroke="currentColor" strokeWidth="1.6" />
                      <circle cx="12" cy="9.5" r="2.5" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                    {extras.location}
                  </p>
                )}
              </div>
              <div className="relative mt-auto flex gap-3 pt-10">
                <button
                  type="button"
                  disabled={!extras}
                  onClick={() => setEditing(true)}
                  className="h-11 flex-1 rounded-full bg-chalk px-5 text-sm font-medium text-night transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  Edit profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    signOut()
                    navigate('/')
                  }}
                  className="h-11 rounded-full border border-chalk/30 px-5 text-sm text-chalk transition-colors hover:bg-chalk/10"
                >
                  Log out
                </button>
              </div>
            </div>

            <div className="col-span-12 rounded-2xl border border-line p-5 md:col-span-8 md:p-8">
              <p className="eyebrow">Details</p>
              <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                <InfoTile label="Born" value={extras?.dob ? formatLongDate(extras.dob) : null} />
                <InfoTile label="Gender" value={genderLabel(extras?.gender ?? null)} />
                <InfoTile label="Phone" value={`+91 ${formatPhone(session.phone)}`} href={`tel:+91${session.phone}`} />
                <InfoTile
                  label="Emergency contact"
                  value={lastEmergency ? `+91 ${formatPhone(lastEmergency)}` : null}
                  href={lastEmergency ? `tel:+91${lastEmergency}` : undefined}
                />
                <InfoTile label="Location" value={extras?.location ?? null} />
                <InfoTile label="Email" value={session.email} href={`mailto:${session.email}`} />
              </dl>
            </div>
          </div>

          <div ref={statsRef} className="container-site mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6 md:mt-12">
            <StatTile label="Events registered" value={live.length} start={inView} />
            <StatTile label="Runs completed" value={runsDone} start={inView} />
            <StatTile label="Total km · verified runs" value={eventKm} suffix=" km" start={inView} />
          </div>
        </section>

        {/* Builder credit: space above on the white, flush against the grey registrations section below. */}
        <section className="bg-page pt-10 md:pt-16">
          <SketchXFlowBand className="border-b" />
        </section>

        {/* 03 · My registrations (runs still to come) · 04 · Past events */}
        <section className="bg-band py-14 md:py-24">
          <div className="container-site grid grid-cols-12 gap-6">
            <Reveal className="col-span-12 overflow-x-auto rounded-2xl bg-page p-5 md:p-8">
              <p className="eyebrow">03 · My registrations</p>
              {registrations === undefined ? (
                <p className="mt-6 text-[15px] text-faint">Loading your registrations…</p>
              ) : upcoming.length === 0 ? (
                <div className="mt-6">
                  <p className="text-[15px] text-muted">
                    {live.length === 0 ? "You haven't registered for a run yet." : "You're not registered for an upcoming run."}
                  </p>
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
                    {upcoming.map((r) => (
                      <tr key={r.id}>
                        <td className="py-4">
                          {r.event}
                        </td>
                        <td className="py-4 text-muted">{formatLongDate(r.date)}</td>
                        <td className="py-4 font-display font-semibold">{kmLabel(r.km, r.warmup)}</td>
                        <td className="py-4 text-right">
                          <StatusChip status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Reveal>
            {registrations !== undefined && (
              <Reveal className="col-span-12">
                <PastEvents runs={past} attendanceTaken={attendanceTaken} />
              </Reveal>
            )}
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
