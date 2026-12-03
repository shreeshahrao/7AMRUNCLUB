import type { Distance, Status } from '../data/site'
import { supabase } from './supabase'

// ---------------------------------------------------------------------------
// Runner: register for the published run

type SubmitResult = { ok: true } | { ok: false; error: 'already' | 'closed' | 'upload' | 'network' }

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
  })
  if (!error) return { ok: true }
  if (error.code === '23505') return { ok: false, error: 'already' } // unique (event_id, user_id)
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
  const { data, error } = await supabase
    .from('events')
    .select('id, batch_no, title, event_date, fee_inr, status')
    .order('event_date', { ascending: false })
  if (error || !data) return []
  return data.map((e) => ({ id: e.id, batch: e.batch_no, title: e.title, date: e.event_date, feeInr: e.fee_inr, status: e.status }))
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
