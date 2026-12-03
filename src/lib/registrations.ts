import type { Distance, Status } from '../data/site'
import { supabase } from './supabase'

// ---------------------------------------------------------------------------
// Runner: register for the published run

type SubmitResult = { ok: true } | { ok: false; error: 'already' | 'closed' | 'invite-used' | 'upload' | 'network' }

/** Whether an invite link is for this run and still unused. Runners can't read invites directly. */
export async function checkInvite(inviteId: string, eventId: string): Promise<'valid' | 'used' | 'invalid'> {
  if (!/^[0-9a-f-]{36}$/i.test(inviteId)) return 'invalid'
  const { data, error } = await supabase.rpc('invite_status', { p_invite: inviteId })
  const row = (data as { event_id: string; valid: boolean }[] | null)?.[0]
  if (error || !row || row.event_id !== eventId) return 'invalid'
  return row.valid ? 'valid' : 'used'
}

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
  /** From an admin's invite link; lets this one runner in while the run is closed or full. */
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
// Admin: invite links for one person to register while a run is closed or full

export interface Invite {
  id: string
  label: string
  createdAt: string
  usedBy: string | null // runner's name once used
  usedAt: string | null
}

export const inviteLink = (id: string) => `${window.location.origin}/register?invite=${id}`

export async function fetchInvites(eventId: string): Promise<Invite[] | null> {
  const { data, error } = await supabase
    .from('registration_invites')
    .select('id, label, created_at, used_at, profiles(full_name)')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
  if (error || !data) return null
  return data.map((i) => {
    const p = (Array.isArray(i.profiles) ? i.profiles[0] : i.profiles) as { full_name: string } | null
    return { id: i.id, label: i.label, createdAt: i.created_at, usedAt: i.used_at, usedBy: p?.full_name ?? null }
  })
}

export async function createInvite(eventId: string, label: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('registration_invites')
    .insert({ event_id: eventId, label: label.trim() })
    .select('id')
    .single()
  return error ? null : data.id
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
