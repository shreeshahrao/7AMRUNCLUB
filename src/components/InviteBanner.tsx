import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { formatDay } from '../data/site'
import { fetchMyInvites, type MyInvite } from '../lib/registrations'
import { useSession } from '../lib/session'

/**
 * Tells a signed-in runner an admin has invited them (Admin → Event → Invite runners).
 * Fixed to the bottom of the Home screen only; it can't be dismissed and stays
 * until they register, the invite is removed, or the run starts. "Register now" is the
 * only way the invite is applied on the Registration page (?invite=<id>, with ?run=<id> so it
 * opens the invited run when several are open).
 */
export function InviteBanner() {
  const session = useSession()
  const [invites, setInvites] = useState<MyInvite[]>([])

  useEffect(() => {
    if (!session) return setInvites([])
    let live = true
    fetchMyInvites(session.uid).then((mine) => live && setInvites(mine))
    return () => {
      live = false
    }
  }, [session])

  const invite = invites[0]

  // Drop it the moment the run starts, even if the page has been open since before.
  useEffect(() => {
    if (!invite) return
    const ms = invite.startsAt.getTime() - Date.now()
    if (ms > 2 ** 31 - 1) return // more than ~24 days away: a reload will catch it first
    const id = window.setTimeout(() => setInvites((list) => list.filter((i) => i.id !== invite.id)), Math.max(0, ms))
    return () => window.clearTimeout(id)
  }, [invite])

  if (!invite) return null

  return (
    <div role="status" className="fixed inset-x-0 bottom-0 z-40 p-3 md:bottom-6 md:p-0">
      <div className="mx-auto flex max-w-[640px] animate-rise items-center gap-4 rounded-2xl bg-night px-5 py-4 text-chalk shadow-[0_12px_32px_rgba(0,0,0,0.25)] md:px-6">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-[0.18em] text-chalk/60">You're invited</p>
          <p className="mt-1 text-[15px] leading-snug md:truncate">
            {invite.eventTitle} · {formatDay(invite.eventDate)}
          </p>
        </div>
        <Link
          to={`/register?run=${invite.eventId}&invite=${invite.id}`}
          className="shrink-0 rounded-full bg-chalk px-5 py-2.5 text-sm font-medium text-night transition-opacity hover:opacity-90"
        >
          Register now →
        </Link>
      </div>
    </div>
  )
}
