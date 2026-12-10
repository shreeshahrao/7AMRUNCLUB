import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { createInvite, fetchInvites, fetchRunnerOptions, type RunnerOption } from '../lib/registrations'
import { initialsOf } from './ProfileDialog'

/**
 * Registrations → Invite runners: everyone who has signed in but hasn't registered for this run,
 * searchable by name, email or phone, each with Invite. An invite is personal: it shows on that
 * runner's Home and Registration page and lets them register even if the run is full or closed.
 */
export function InviteRunnersDialog({
  eventId,
  title,
  registeredUserIds,
  onClose,
}: {
  eventId: string
  title: string
  /** Runners already registered for this run (any status): left out of the list. */
  registeredUserIds: Set<string>
  onClose: () => void
}) {
  const [runners, setRunners] = useState<RunnerOption[] | undefined>(undefined)
  const [invited, setInvited] = useState<Map<string, 'open' | 'used'>>(new Map())
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    Promise.all([fetchRunnerOptions(), fetchInvites(eventId)]).then(([rs, invites]) => {
      if (!live) return
      if (rs === null) setError("Couldn't load runners. Check your internet and try again.")
      setRunners(rs ?? [])
      const m = new Map<string, 'open' | 'used'>()
      for (const i of invites ?? []) if (i.forUserId) m.set(i.forUserId, i.usedAt ? 'used' : 'open')
      setInvited(m)
    })
    return () => {
      live = false
    }
  }, [eventId])

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const notRegistered = useMemo(() => (runners ?? []).filter((r) => !registeredUserIds.has(r.id)), [runners, registeredUserIds])
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    const digits = t.replace(/\D/g, '')
    return notRegistered.filter(
      (r) => !t || r.name.toLowerCase().includes(t) || r.email.toLowerCase().includes(t) || (digits.length > 2 && r.phone.includes(digits)),
    )
  }, [notRegistered, q])

  async function invite(r: RunnerOption) {
    setBusy(r.id)
    setError('')
    if (await createInvite(eventId, r)) setInvited((m) => new Map(m).set(r.id, 'open'))
    else setError(`Couldn't invite ${r.name}. Check your internet and try again.`)
    setBusy(null)
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-runners-title"
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-night/70 p-4 md:items-center"
      onClick={onClose}
    >
      <div className="my-auto flex max-h-[min(720px,calc(100vh-2rem))] w-full max-w-[560px] animate-rise flex-col rounded-2xl bg-page p-5 md:p-8" onClick={(ev) => ev.stopPropagation()}>
        <p className="eyebrow text-faint">Invite runners</p>
        <h3 id="invite-runners-title" className="mt-2 text-[24px] font-light leading-tight md:text-[26px]">
          {title}
        </h3>
        <p className="mt-2 text-sm text-muted">
          Signed-in runners who haven't registered for this run. An invite shows on their Home and Registration page, and
          lets them register even if the run is full or closed.
        </p>
        <input
          type="search"
          autoFocus
          placeholder="Search name, email or phone"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="mt-4 h-12 w-full rounded-lg bg-band px-4 text-sm outline-none focus:ring-2 focus:ring-ink/60"
        />
        {error && <p role="alert" className="mt-3 text-sm text-[#dc2626]">! {error}</p>}
        <div className="-mx-1 mt-3 min-h-[120px] flex-1 overflow-y-auto px-1">
          {runners === undefined ? (
            <p className="py-8 text-center text-sm text-muted">Loading runners…</p>
          ) : notRegistered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Everyone who has signed in is already registered.</p>
          ) : shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No one matches “{q}”.</p>
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((r) => {
                const state = invited.get(r.id)
                return (
                  <li key={r.id} className="flex items-center gap-3 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-line font-display text-xs font-semibold text-muted">
                      {initialsOf(r.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] capitalize">{r.name}</span>
                      <span className="block truncate text-xs text-faint">
                        {r.email}
                        {r.phone && ` · ${r.phone}`}
                      </span>
                    </span>
                    {state ? (
                      <span className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs text-muted">{state === 'used' ? 'Invite used' : 'Invited ✓'}</span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => invite(r)}
                        className="h-9 shrink-0 rounded-full bg-ink px-4 text-xs font-medium text-page transition-opacity hover:opacity-90 disabled:opacity-40"
                      >
                        {busy === r.id ? 'Inviting…' : 'Invite'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-xs text-faint">{runners ? `${notRegistered.length} not registered` : ''}</p>
          <button type="button" onClick={onClose} className="text-sm text-muted underline underline-offset-4">
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
