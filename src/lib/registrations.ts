import { mainAdminEmail, type Distance, type Status } from '../data/site'
import { ageFrom, type Gender } from './profile'
import { supabase } from './supabase'

// ---------------------------------------------------------------------------
// Runner: register for the published run

type SubmitResult = { ok: true } | { ok: false; error: 'already' | 'closed' | 'invite-used' | 'upload' | 'network' }

/**
 * Uploads the payment screenshot (if any) to payment-proofs/{uid}/… (private: the runner
 * and admins can read it), then saves the registration as pending for an admin to verify.
 * Free (₹0) runs have no screenshot.
 */
export async function submitRegistration(input: {
  eventId: string
  uid: string
  fullName: string
  phone: string
  emergency: string
  /** The km run: 5, 3, or the warm-up's km when `warmup`. */
  km: number
  warmup: boolean
  /** null for a free run */
  proof: File | null
  /** "Have you run with 7 AM RUN CLUB before?" */
  ranBefore: boolean
  /** The admin's invite for this runner; lets them in while the run is closed or full. */
  inviteId?: string
}): Promise<SubmitResult> {
  let path: string | null = null
  if (input.proof) {
    const ext = input.proof.name.split('.').pop()?.toLowerCase() || 'jpg'
    path = `${input.uid}/${input.eventId}-${Date.now()}.${ext}`
    const up = await supabase.storage.from('payment-proofs').upload(path, input.proof, { contentType: input.proof.type })
    if (up.error) return { ok: false, error: 'upload' }
  }

  const { error } = await supabase.from('registrations').insert({
    event_id: input.eventId,
    user_id: input.uid,
    full_name: input.fullName.trim(),
    phone: input.phone,
    emergency_contact: input.emergency,
    distance_km: input.km,
    payment_path: path,
    waiver_accepted_at: new Date().toISOString(),
    ran_before: input.ranBefore,
    // Only sent for a warm-up, so 5 KM / 3 KM sign-ups still save before the warm-up migration has run.
    ...(input.warmup ? { warmup: true } : {}),
    ...(input.inviteId ? { invite_id: input.inviteId } : {}),
  })
  if (!error) return { ok: true }
  if (error.code === '23505') return { ok: false, error: 'already' } // unique (event_id, user_id)
  if (error.code === 'P0001' && /invite/i.test(error.message)) return { ok: false, error: 'invite-used' }
  // The insert policy refuses once the run is closed, past, or full.
  if (error.code === '42501') return { ok: false, error: 'closed' }
  return { ok: false, error: 'network' }
}

export interface MyEntry {
  km: number
  warmup: boolean
  status: Status
  /** Secret code shown as the check-in QR (migration 20261209160000); null before it has run. */
  checkinCode: string | null
  /** When an admin marked them present at the run. */
  attendedAt: string | null
}

/**
 * The runner's own registration for this run, so coming back to Register shows
 * "You're registered" (and no Pay step) instead of the form. null when they haven't
 * registered, or if the lookup fails (the insert would still refuse a duplicate).
 */
export async function fetchMyEntry(uid: string, eventId: string): Promise<MyEntry | null> {
  const { data } = await supabase
    .from('registrations')
    .select('*') // '*' so this keeps working before the warm-up migration (warmup) has run
    .eq('user_id', uid)
    .eq('event_id', eventId)
    .maybeSingle()
  return data
    ? {
        km: data.distance_km as number,
        warmup: data.warmup === true,
        status: data.status as Status,
        checkinCode: (data.checkin_token as string | undefined) ?? null,
        attendedAt: (data.attended_at as string | null | undefined) ?? null,
      }
    : null
}

/**
 * Calls onChange when this runner's registrations change (e.g. an admin verifies the
 * payment), and when they come back to the tab. Returns the unsubscribe.
 */
export function watchMyEntry(uid: string, onChange: () => void) {
  const channel = supabase
    .channel(`my-entry-${uid}-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'registrations', filter: `user_id=eq.${uid}` }, onChange)
    .subscribe()
  // Backup for a dropped connection: re-check whenever the tab is shown again.
  const onVisible = () => document.visibilityState === 'visible' && onChange()
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    supabase.removeChannel(channel)
  }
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
  /** The warm-up run's km, or null for none. */
  warmupKm: number | null
  details: string
  upiId: string | null
  coverPath: string | null
  /** Carousel images after the cover, in order. */
  galleryPaths: string[]
  qrPath: string | null
  maxRunners: number | null
  registrationOpen: boolean
  highlights: { title: string; detail: string }[]
  /** Registrations that aren't rejected, i.e. what counts against max runners. */
  registered: number
}

export interface AdminRegistrant {
  id: string
  userId: string
  name: string
  age: number | null
  gender: Gender | null
  /** Their answer to "Have you run with 7 AM RUN CLUB before?"; null if not asked then. */
  ranBefore: boolean | null
  phone: string
  emergency: string
  km: number
  warmup: boolean
  /** ₹ the run cost when they registered (migration 20261205080000); null on older rows / before it's run. */
  amount: number | null
  avatar: string | null // uploaded profile photo (signed URL), else their Google photo
  proof: string | null // signed URL of the payment screenshot
  at: string
  status: Status
  /** When they were marked present at the run (scanned or by hand); null if not yet. */
  attendedAt: string | null
  /** They were sent the "You're confirmed" email (rejecting or deleting them now emails them too). */
  confirmationSent: boolean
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
    warmupKm: (e.warmup_km as number | null | undefined) ?? null,
    details: e.details ?? '',
    upiId: e.upi_id,
    coverPath: e.cover_path,
    galleryPaths: (e.gallery_paths ?? []) as string[],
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
type InviteEvent = { title: string; event_date: string; start_time?: string | null; status: string }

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

/** Every signed-in runner (not admins), A–Z: Registrations → Invite runners filters it in the browser. */
export async function fetchRunnerOptions(): Promise<RunnerOption[] | null> {
  const { data, error } = await supabase.from('profiles').select('id, full_name, email, phone').eq('role', 'runner').order('full_name')
  if (error || !data) return null
  return data.map((p) => ({ id: p.id, name: p.full_name, email: p.email ?? '', phone: p.phone ?? '' }))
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

export interface RunnerRow {
  id: string
  name: string
  email: string
  phone: string | null // null when it's still the Google sign-up placeholder
  age: number | null
  gender: Gender | null
  location: string | null
  avatar: string | null
  joined: string
  /** Runs registered for on the site (rejected ones not counted). */
  runs: number
  /** first = new to 7AM, returning = ran before, unknown = never registered / not answered. */
  firstRun: 'first' | 'returning' | 'unknown'
}

/**
 * Admin → Runners "Delete": removes the runner's account, and with it their profile, every
 * registration and invite (database cascade, migration 20261207120000), then their avatar and
 * payment screenshots from storage. They can sign up again with Google as a new runner.
 * Returns an error message, or null when it worked.
 */
export async function deleteRunner(id: string): Promise<string | null> {
  // Note the files first: once the account is gone, the rows that point at them are too.
  const [{ data: regs }, { data: profile }] = await Promise.all([
    supabase.from('registrations').select('payment_path').eq('user_id', id),
    supabase.from('profiles').select('avatar_path').eq('id', id).maybeSingle(),
  ])
  const { error } = await supabase.rpc('admin_delete_runner', { p_user: id })
  if (error) return error.message || "Couldn't delete this runner. Check your internet and try again."
  // A leftover file is harmless, so these don't fail the delete.
  const proofs = (regs ?? []).flatMap((r) => (r.payment_path ? [r.payment_path as string] : []))
  if (proofs.length) await supabase.storage.from('payment-proofs').remove(proofs)
  if (profile?.avatar_path) await supabase.storage.from('avatars').remove([profile.avatar_path as string])
  return null
}

/** Every signed-in runner, for Admin → Runners. */
export async function fetchRunners(): Promise<RunnerRow[] | null> {
  const { data, error } = await supabase
    .from('profiles')
    // '*' so this keeps working whichever optional columns exist yet.
    .select('*, registrations(*)')
    .eq('role', 'runner')
    .order('created_at', { ascending: false })
  if (error || !data) return null

  const paths = data.flatMap((p) => (p.avatar_path ? [p.avatar_path as string] : []))
  const avatars = await sign('avatars', paths)
  return data.map((p) => {
    const regs = ((p.registrations ?? []) as { status: Status; ran_before?: boolean | null }[]).filter((r) => r.status !== 'rejected')
    const firstRun: RunnerRow['firstRun'] =
      regs.some((r) => r.ran_before === true) || regs.length > 1
        ? 'returning'
        : regs.some((r) => r.ran_before === false)
          ? 'first'
          : 'unknown'
    return {
      id: p.id,
      name: p.full_name,
      email: p.email,
      phone: p.phone && p.phone !== '0000000000' ? p.phone : null,
      age: p.dob ? ageFrom(p.dob) : (p.age ?? null),
      gender: (p.gender as Gender | null) ?? null,
      location: p.location ?? null,
      avatar: (p.avatar_path ? avatars.get(p.avatar_path) : undefined) ?? p.google_photo_url ?? null,
      joined: p.created_at,
      runs: regs.length,
      firstRun,
    }
  })
}

export interface AdminRow {
  id: string
  name: string
  email: string
  phone: string | null // null when it's still the Google sign-up placeholder
  avatar: string | null
  joined: string
  /** The club's own account (data/site mainAdminEmail); the rest are sub-admins. */
  main: boolean
}

/**
 * The admin team, for Admin → Runners. Main admin first, then the sub-admins oldest first
 * (the order they joined). Admins can read every profile, so this needs no new policy.
 */
export async function fetchAdmins(): Promise<AdminRow[] | null> {
  const { data, error } = await supabase
    .from('profiles')
    // '*' so this keeps working whichever optional columns exist yet.
    .select('*')
    .eq('role', 'admin')
    .order('created_at', { ascending: true })
  if (error || !data) return null

  const avatars = await sign(
    'avatars',
    data.flatMap((p) => (p.avatar_path ? [p.avatar_path as string] : [])),
  )
  return data
    .map((p) => ({
      id: p.id,
      name: p.full_name,
      email: p.email,
      phone: p.phone && p.phone !== '0000000000' ? p.phone : null,
      avatar: (p.avatar_path ? avatars.get(p.avatar_path) : undefined) ?? p.google_photo_url ?? null,
      joined: p.created_at,
      main: (p.email as string)?.toLowerCase() === mainAdminEmail,
    }))
    .sort((a, b) => Number(b.main) - Number(a.main))
}

export interface MyInvite {
  id: string
  eventId: string
  eventTitle: string
  eventDate: string
  /** When the run starts; the invite stops counting from this moment. */
  startsAt: Date
}

/**
 * The signed-in runner's unused personal invites to published runs that haven't started
 * yet and that they haven't registered for some other way (e.g. before being invited).
 */
export async function fetchMyInvites(uid: string): Promise<MyInvite[]> {
  const [{ data, error }, mine] = await Promise.all([
    supabase
      .from('registration_invites')
      .select('id, event_id, events(title, event_date, start_time, status)')
      .eq('user_id', uid) // admins can read every invite, so filter to this runner explicitly
      .is('used_at', null),
    supabase.from('registrations').select('event_id').eq('user_id', uid),
  ])
  if (error || !data) return []
  const registered = new Set((mine.data ?? []).map((r) => r.event_id as string))
  const now = Date.now()
  return data.flatMap((i) => {
    const e = one(i.events as InviteEvent | InviteEvent[] | null)
    if (!e || e.status !== 'published' || registered.has(i.event_id)) return []
    // Local date + start time, e.g. 25 Dec 07:00 — gone from 07:00, not from midnight.
    const startsAt = new Date(`${e.event_date}T${String(e.start_time ?? '07:00').slice(0, 5)}:00`)
    return startsAt.getTime() > now ? [{ id: i.id, eventId: i.event_id, eventTitle: e.title, eventDate: e.event_date, startsAt }] : []
  })
}

/**
 * Deletes a run and everything that belongs to it: its registrations (with their payment
 * screenshots), its invites and its cover / QR images. Runners' accounts are untouched.
 * Registrations go first because the database won't drop a run that still has them.
 */
export async function deleteEvent(ev: AdminEventOption): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: regs, error: readErr } = await supabase.from('registrations').select('id, payment_path').eq('event_id', ev.id)
  if (readErr) return { ok: false, error: readErr.message }

  if (regs.length) {
    // Through the RPC so runners aren't emailed one by one that their registration was cancelled
    // (migration 20261210120000); a plain delete before that migration has run.
    const rpc = await supabase.rpc('admin_delete_run_registrations', { p_event: ev.id })
    const missing = rpc.error && (rpc.error.code === 'PGRST202' || rpc.error.code === '42883')
    const { error } = missing ? await supabase.from('registrations').delete().eq('event_id', ev.id) : rpc
    if (error) return { ok: false, error: error.message }
  }
  const { error } = await supabase.from('events').delete().eq('id', ev.id) // invites go with it (on delete cascade)
  if (error) return { ok: false, error: error.message }

  // Files last, once the rows are gone; a leftover file is harmless, a missing one isn't.
  const proofs = regs.flatMap((r) => (r.payment_path ? [r.payment_path as string] : []))
  if (proofs.length) await supabase.storage.from('payment-proofs').remove(proofs)
  const images = [ev.coverPath, ev.qrPath, ...ev.galleryPaths].filter((p): p is string => !!p)
  if (images.length) await supabase.storage.from('public-media').remove(images)
  return { ok: true }
}

/**
 * Admin only (RLS "registrations: admin deletes"): removes one runner's registration and its
 * payment screenshot so they can register for the run again, e.g. after a wrong distance or
 * screenshot. `.select()` confirms a row really went (RLS would otherwise fail silently).
 */
export async function resetRegistration(id: string): Promise<boolean> {
  const { data, error } = await supabase.from('registrations').delete().eq('id', id).select('payment_path')
  if (error || !data?.length) return false
  const path = data[0].payment_path as string | null
  if (path) await supabase.storage.from('payment-proofs').remove([path]) // a leftover file is harmless
  return true
}

/** Deletes a link so it stops working; used ones are kept as a record. */
export async function revokeInvite(id: string) {
  const { error } = await supabase.from('registration_invites').delete().eq('id', id).is('used_at', null)
  return !error
}

export async function fetchRegistrants(eventId: string): Promise<AdminRegistrant[] | null> {
  const { data, error } = await supabase
    .from('registrations')
    // '*' so this keeps working whichever optional columns (ran_before, gender, …) exist yet.
    // The runner's profile, by name of the link: a bare profiles(*) breaks (PGRST201) as soon as
    // registrations gets any second link to profiles.
    .select('*, profiles!registrations_user_id_fkey(*)')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
  if (error || !data) return null

  const rows = data.map((r) => {
    const p = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as {
      age: number
      dob?: string | null
      gender?: Gender | null
      avatar_path: string | null
      google_photo_url?: string | null
    } | null
    return {
      r,
      // From the date of birth when there is one, so it's right on the day of the run.
      age: p?.dob ? ageFrom(p.dob) : (p?.age ?? null),
      gender: p?.gender ?? null,
      avatarPath: p?.avatar_path ?? null,
      googlePhoto: p?.google_photo_url ?? null,
    }
  })
  const [avatars, proofs] = await Promise.all([
    sign('avatars', rows.flatMap((x) => (x.avatarPath ? [x.avatarPath] : []))),
    sign('payment-proofs', rows.flatMap((x) => (x.r.payment_path ? [x.r.payment_path as string] : []))),
  ])
  return rows.map(({ r, age, gender, avatarPath, googlePhoto }) => ({
    id: r.id,
    userId: r.user_id as string,
    name: r.full_name,
    age,
    gender,
    ranBefore: (r.ran_before as boolean | null | undefined) ?? null,
    phone: r.phone,
    emergency: r.emergency_contact,
    km: r.distance_km as number,
    warmup: r.warmup === true,
    amount: typeof r.amount_inr === 'number' ? r.amount_inr : null,
    // Photo uploaded in Edit profile first, then the Google one.
    avatar: (avatarPath ? avatars.get(avatarPath) : undefined) ?? googlePhoto,
    proof: r.payment_path ? (proofs.get(r.payment_path) ?? null) : null,
    at: r.created_at,
    status: r.status as Status,
    attendedAt: (r.attended_at as string | null | undefined) ?? null,
    confirmationSent: !!r.confirmation_sent_at,
  }))
}

export async function setRegistrationStatus(id: string, status: Status) {
  const { error } = await supabase
    .from('registrations')
    .update({ status, reviewed_at: new Date().toISOString() })
    .eq('id', id)
  return !error
}

// ---------- attendance (migration 20261209160000) ----------

/** What the check-in QR holds: a prefix (so other QR codes are recognised as not ours) and the code. */
const CHECKIN_PREFIX = '7AMRUN-CHECKIN:'
export const checkinPayload = (code: string) => CHECKIN_PREFIX + code
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** The code from a scanned QR, or null when it isn't a 7AM check-in code. */
export function parseCheckin(text: string): string | null {
  const t = text.trim()
  const code = t.startsWith(CHECKIN_PREFIX) ? t.slice(CHECKIN_PREFIX.length) : t
  return UUID.test(code) ? code.toLowerCase() : null
}

/** Check-in is for paid runs only, once an admin has verified the payment (free runs have no QR). */
export const canCheckIn = (status: Status) => status === 'verified'

export type CheckInResult =
  | { kind: 'ok' | 'already'; id: string; name: string; km: number; warmup: boolean; at: string }
  | { kind: 'not-confirmed'; name: string; status: Status }
  | { kind: 'other-run'; name: string; run: string }
  | { kind: 'unknown' | 'error' }

/**
 * Admin, at the run: marks the runner whose QR was scanned as present. Only for this run, and
 * only once their payment is verified; scanning twice answers "already" with the first time.
 */
export async function checkInByCode(eventId: string, code: string, adminId: string): Promise<CheckInResult> {
  const { data: r, error } = await supabase
    .from('registrations')
    .select('id, event_id, full_name, distance_km, warmup, status, attended_at, events(title)')
    .eq('checkin_token', code)
    .maybeSingle()
  if (error) return { kind: 'error' }
  if (!r) return { kind: 'unknown' }
  const ev = (Array.isArray(r.events) ? r.events[0] : r.events) as { title: string } | null
  const name = r.full_name as string
  if (r.event_id !== eventId) return { kind: 'other-run', name, run: ev?.title ?? 'another run' }
  if (!canCheckIn(r.status as Status)) return { kind: 'not-confirmed', name, status: r.status as Status }
  const base = { id: r.id as string, name, km: r.distance_km as number, warmup: r.warmup === true }
  if (r.attended_at) return { kind: 'already', ...base, at: r.attended_at as string }
  // Only stamps a row that isn't stamped yet, so two admins scanning at once can't overwrite the time.
  const { data: done, error: updError } = await supabase
    .from('registrations')
    .update({ attended_at: new Date().toISOString(), attended_by: adminId })
    .eq('id', r.id)
    .is('attended_at', null)
    .select('attended_at')
  if (updError) return { kind: 'error' }
  if (!done?.length) {
    const { data: again } = await supabase.from('registrations').select('attended_at').eq('id', r.id).maybeSingle()
    return { kind: 'already', ...base, at: (again?.attended_at as string | undefined) ?? new Date().toISOString() }
  }
  return { kind: 'ok', ...base, at: done[0].attended_at as string }
}

/** Admin, by hand from the list (say a runner's phone died): marks present, or undoes it. */
export async function setAttendance(id: string, present: boolean, adminId: string) {
  const { error } = await supabase
    .from('registrations')
    .update(present ? { attended_at: new Date().toISOString(), attended_by: adminId } : { attended_at: null, attended_by: null })
    .eq('id', id)
  return !error
}
