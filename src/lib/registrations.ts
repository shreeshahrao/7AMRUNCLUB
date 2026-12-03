import type { Distance, Status } from '../data/site'
import { supabase } from './supabase'

// ---------------------------------------------------------------------------
// Runner: register for the published run

type SubmitResult = { ok: true } | { ok: false; error: 'already' | 'closed' | 'invite-used' | 'upload' | 'network' }

/**
 * Uploads the payment screenshot to payment-proofs/{uid}/… (private: the runner and
 * admins can read it), then saves the registration as pending for an admin to verify.
 */
export async function submitRegistration(input: {
  eventId: string
  uid: string
  fullName: string
  phone: string
  emergency: string
  km: Distance
  proof: File
  /** The admin's invite for this runner; lets them in while the run is closed or full. */
  inviteId?: string
}): Promise<SubmitResult> {
  const ext = input.proof.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${input.uid}/${input.eventId}-${Date.now()}.${ext}`
  const up = await supabase.storage.from('payment-proofs').upload(path, input.proof, { contentType: input.proof.type })
  if (up.error) return { ok: false, error: 'upload' }

  const { error } = await supabase.from('registrations').insert({
    event_id: input.eventId,
    user_id: input.uid,
    full_name: input.fullName.trim(),
    phone: input.phone,
    emergency_contact: input.emergency,
    distance_km: input.km,
    payment_path: path,
    waiver_accepted_at: new Date().toISOString(),
    ...(input.inviteId ? { invite_id: input.inviteId } : {}),
  })
  if (!error) return { ok: true }
  if (error.code === '23505') return { ok: false, error: 'already' } // unique (event_id, user_id)
  if (error.code === 'P0001' && /invite/i.test(error.message)) return { ok: false, error: 'invite-used' }
  // The insert policy refuses once the run is closed, past, or full.
  if (error.code === '42501') return { ok: false, error: 'closed' }
  return { ok: false, error: 'network' }
}

// ---------------------------------------------------------------------------
// Admin: events and their registrants

export interface AdminEventOption {
  id: string
  batch: number
  title: string
  date: string
  feeInr: number
  status: 'draft' | 'published'
  // Everything else the Event tab needs to reopen a run for editing.
  startTime: string // "07:00"
  meetingPoint: string
  mapUrl: string | null
  distances: Distance[]
  details: string
  upiId: string | null
  coverPath: string | null
  qrPath: string | null
  maxRunners: number | null
  registrationOpen: boolean
  highlights: { title: string; detail: string }[]
  /** Registrations that aren't rejected, i.e. what counts against max runners. */
  registered: number
}

export interface AdminRegistrant {
  id: string
  name: string
  age: number | null
  phone: string
  emergency: string
  km: Distance
  avatar: string | null // uploaded profile photo (signed URL), else their Google photo
  proof: string | null // signed URL of the payment screenshot
  at: string
  status: Status
}

const SIGNED_FOR = 60 * 60 // seconds

/** Signed URLs for private files, keyed by path. Missing or failed paths are left out. */
async function sign(bucket: 'avatars' | 'payment-proofs', paths: string[]) {
  const unique = [...new Set(paths)]
  if (unique.length === 0) return new Map<string, string>()
  const { data } = await supabase.storage.from(bucket).createSignedUrls(unique, SIGNED_FOR)
  return new Map((data ?? []).filter((d) => d.path && d.signedUrl).map((d) => [d.path as string, d.signedUrl]))
}

/** Every run, newest first (admins also see drafts). */
export async function fetchAdminEvents(): Promise<AdminEventOption[]> {
  const [{ data, error }, regs] = await Promise.all([
    supabase.from('events').select('*').order('event_date', { ascending: false }),
    supabase.from('registrations').select('event_id').neq('status', 'rejected'),
  ])
  if (error || !data) return []
  const counts = new Map<string, number>()
  for (const r of regs.data ?? []) counts.set(r.event_id, (counts.get(r.event_id) ?? 0) + 1)
  return data.map((e) => ({
    id: e.id,
    batch: e.batch_no,
    title: e.title,
    date: e.event_date,
    feeInr: e.fee_inr,
    status: e.status,
    startTime: String(e.start_time).slice(0, 5),
    meetingPoint: e.meeting_point,
    mapUrl: e.map_url,
    distances: e.distances as Distance[],
    details: e.details ?? '',
    upiId: e.upi_id,
    coverPath: e.cover_path,
    qrPath: e.qr_path,
    maxRunners: e.max_runners,
    registrationOpen: e.registration_open,
    highlights: (e.highlights ?? []) as { title: string; detail: string }[],
    registered: counts.get(e.id) ?? 0,
  }))
}

// ---------------------------------------------------------------------------
// Admin: invite a runner to register while a run is closed or full (no links)

export interface Invite {
  id: string
  label: string
  createdAt: string
  /** The invited runner; only their account can use it. */
  forUser: string | null
  forUserId: string | null
  usedBy: string | null // runner's name once used
  usedAt: string | null
}

const one = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)
type Named = { full_name: string }
type InviteEvent = { title: string; event_date: string; status: string }

export async function fetchInvites(eventId: string): Promise<Invite[] | null> {
  // Two links to profiles (who it's for, who used it), so each is named.
  const { data, error } = await supabase
    .from('registration_invites')
    .select(
      'id, label, created_at, used_at, user_id, used:profiles!registration_invites_used_by_fkey(full_name), invitee:profiles!registration_invites_user_id_fkey(full_name)',
    )
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
  if (error || !data) return null
  return data.map((i) => ({
    id: i.id,
    label: i.label,
    createdAt: i.created_at,
    usedAt: i.used_at,
    forUser: i.user_id ? (one(i.invitee as Named | Named[] | null)?.full_name ?? i.label) : null,
    forUserId: i.user_id ?? null,
    usedBy: one(i.used as Named | Named[] | null)?.full_name ?? null,
  }))
}

/** Invites one runner: it shows on their Registration page and works only for their account. */
export async function createInvite(eventId: string, runner: RunnerOption): Promise<boolean> {
  const { error } = await supabase.from('registration_invites').insert({ event_id: eventId, label: runner.name, user_id: runner.id })
  return !error
}

export interface RunnerOption {
  id: string
  name: string
  email: string
  phone: string
}

/** Signed-in runners matching a name, email or phone, for picking who gets an invite. */
export async function searchRunners(q: string): Promise<RunnerOption[]> {
  // PostgREST's or() filter treats , ( ) as syntax, so keep the query to plain characters.
  const term = q.replace(/[^\p{L}\p{N}@.\s_-]/gu, '').trim()
  if (term.length < 2) return []
  const like = `%${term}%`
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone')
    .eq('role', 'runner')
    .or(`full_name.ilike.${like},email.ilike.${like},phone.ilike.${like}`)
    .order('full_name')
    .limit(8)
  if (error || !data) return []
  return data.map((p) => ({ id: p.id, name: p.full_name, email: p.email, phone: p.phone }))
}

export interface MyInvite {
  id: string
  eventId: string
  eventTitle: string
  eventDate: string
}

/** The signed-in runner's unused personal invites to upcoming published runs. */
export async function fetchMyInvites(uid: string): Promise<MyInvite[]> {
  const { data, error } = await supabase
    .from('registration_invites')
    .select('id, event_id, events(title, event_date, status)')
    .eq('user_id', uid) // admins can read every invite, so filter to this runner explicitly
    .is('used_at', null)
  if (error || !data) return []
  const today = new Date().toISOString().slice(0, 10)
  return data.flatMap((i) => {
    const e = one(i.events as InviteEvent | InviteEvent[] | null)
    return e && e.status === 'published' && e.event_date >= today
      ? [{ id: i.id, eventId: i.event_id, eventTitle: e.title, eventDate: e.event_date }]
      : []
  })
}

/** Deletes a link so it stops working; used ones are kept as a record. */
export async function revokeInvite(id: string) {
  const { error } = await supabase.from('registration_invites').delete().eq('id', id).is('used_at', null)
  return !error
}

export async function fetchRegistrants(eventId: string): Promise<AdminRegistrant[] | null> {
  const { data, error } = await supabase
    .from('registrations')
    // profiles(*) so this still works before the google_photo migration adds its column.
    .select('id, full_name, phone, emergency_contact, distance_km, payment_path, status, created_at, profiles(*)')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
  if (error || !data) return null

  const rows = data.map((r) => {
    const p = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as {
      age: number
      avatar_path: string | null
      google_photo_url?: string | null
    } | null
    return { r, age: p?.age ?? null, avatarPath: p?.avatar_path ?? null, googlePhoto: p?.google_photo_url ?? null }
  })
  const [avatars, proofs] = await Promise.all([
    sign('avatars', rows.flatMap((x) => (x.avatarPath ? [x.avatarPath] : []))),
    sign('payment-proofs', rows.flatMap((x) => (x.r.payment_path ? [x.r.payment_path as string] : []))),
  ])
  return rows.map(({ r, age, avatarPath, googlePhoto }) => ({
    id: r.id,
    name: r.full_name,
    age,
    phone: r.phone,
    emergency: r.emergency_contact,
    km: r.distance_km as Distance,
    // Photo uploaded in Edit profile first, then the Google one.
    avatar: (avatarPath ? avatars.get(avatarPath) : undefined) ?? googlePhoto,
    proof: r.payment_path ? (proofs.get(r.payment_path) ?? null) : null,
    at: r.created_at,
    status: r.status as Status,
  }))
}

export async function setRegistrationStatus(id: string, status: Status) {
  const { error } = await supabase
    .from('registrations')
    .update({ status, reviewed_at: new Date().toISOString() })
    .eq('id', id)
  return !error
}
