import { useEffect, useState } from 'react'
import { stayTunedCover, type Distance, type EventSummary, type Highlight, type Status } from '../data/site'
import { supabase } from './supabase'

/** Today as YYYY-MM-DD in the visitor's own time zone. */
function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const publicMediaUrl = (path: string) => supabase.storage.from('public-media').getPublicUrl(path).data.publicUrl

/**
 * A run counts as over half an hour after its start time (a 7:00 run is gone by 7:30): it
 * leaves Home's and Register's lists then, and moves to the runner's Profile → Past events.
 * The half hour keeps the race pass (and its check-in QR) up for runners still arriving.
 */
export const RUN_OVER_AFTER_MS = 30 * 60_000
/** The check-in QR stays covered until this long before the start (a 7:00 run's QR opens at 6:30). */
export const QR_OPENS_BEFORE_MS = 30 * 60_000
export const runIsOver = (date: string, startTime: string, now = Date.now()) =>
  new Date(`${date}T${startTime.slice(0, 5)}:00`).getTime() + RUN_OVER_AFTER_MS <= now

/**
 * Every run the admin has published that isn't over yet, soonest first ([] when there are none).
 * More than one can be open at once; Home lists them all and Register asks which one.
 * Throws if Supabase can't be reached; useUpcomingEvents handles that.
 */
export async function fetchUpcomingEvents(): Promise<EventSummary[]> {
  // select('*') keeps this working even before the highlights migration has been run.
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('status', 'published')
    .gte('event_date', today())
    .order('event_date')
    .order('start_time')
  if (error) throw error // the hook decides: "Stay Tuned" on first load, keep the old copy on a re-check
  // Today's runs stay until they're over (the page re-checks every 30s, so they drop off on time).
  const open = (data ?? []).filter((e) => !runIsOver(e.event_date, String(e.start_time)))
  return Promise.all(
    open.map(async (e): Promise<EventSummary> => {
      // Only whether it's full: how many registered is for admins (migration 20261205070000).
      // If the check fails the run shows as open; the database still refuses a full run.
      const { data: isFull } = await supabase.rpc('event_full', { p_event: e.id })
      const highlights = ((e.highlights ?? []) as Highlight[]).filter((h) => h?.title?.trim())
      return {
        id: e.id,
        batch: e.batch_no,
        title: e.title,
        date: e.event_date,
        startTime: String(e.start_time).slice(0, 5),
        meetingPoint: e.meeting_point,
        mapUrl: e.map_url ?? null,
        distances: e.distances as Distance[],
        warmupKm: (e.warmup_km as number | null | undefined) ?? null,
        feeInr: e.fee_inr,
        cover: e.cover_path ? publicMediaUrl(e.cover_path) : stayTunedCover,
        gallery: ((e.gallery_paths ?? []) as string[]).map(publicMediaUrl),
        registered: 0, // not shared with visitors
        full: isFull === true,
        maxRunners: e.max_runners,
        registrationOpen: e.registration_open,
        details: e.details ?? '',
        qrUrl: e.qr_path ? publicMediaUrl(e.qr_path) : null,
        upiId: e.upi_id ?? null,
        highlights,
      }
    }),
  )
}

/**
 * Whether this run has sold out (yes/no only: counts are for admins). Asked when Register Now
 * is refused, so the runner sees "Sold out" rather than "Registrations closed". false if the
 * check fails.
 */
export async function isSoldOut(eventId: string): Promise<boolean> {
  const { data } = await supabase.rpc('event_full', { p_event: eventId })
  return data === true
}

export interface MyRegistration {
  id: string
  eventId: string
  event: string
  batch: number
  date: string // ISO date of the run
  startTime: string // HH:MM
  meetingPoint: string
  feeInr: number
  /** When an admin checked them in at the run (paid runs with QR attendance). */
  attendedAt: string | null
  km: number
  /** Signed up for the run's warm-up rather than 5 KM / 3 KM. */
  warmup: boolean
  status: Status
  emergencyContact: string
}

/** The signed-in runner's own registrations, newest run first. RLS limits rows to their own. */
export async function fetchMyRegistrations(uid: string): Promise<MyRegistration[]> {
  const { data, error } = await supabase
    .from('registrations')
    // '*' so this keeps working before the warm-up migration (registrations.warmup) has run.
    .select('*, events(title, batch_no, event_date, start_time, meeting_point, fee_inr)')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
  if (error || !data) return []
  return data
    .map((r) => {
      const e = (Array.isArray(r.events) ? r.events[0] : r.events) as {
        title: string
        batch_no: number
        event_date: string
        start_time: string | null
        meeting_point: string | null
        fee_inr: number | null
      } | null
      return {
        id: r.id as string,
        eventId: r.event_id as string,
        event: e?.title ?? 'Run',
        batch: e?.batch_no ?? 0,
        date: e?.event_date ?? '',
        startTime: String(e?.start_time ?? '07:00').slice(0, 5),
        meetingPoint: e?.meeting_point ?? '',
        feeInr: e?.fee_inr ?? 0,
        attendedAt: (r.attended_at as string | null | undefined) ?? null,
        km: r.distance_km as number,
        warmup: r.warmup === true,
        status: r.status as Status,
        emergencyContact: r.emergency_contact as string,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** undefined while loading, then the runner's registrations ([] for a first-time runner). */
export function useMyRegistrations(uid: string | undefined) {
  const [rows, setRows] = useState<MyRegistration[] | undefined>(undefined)
  useEffect(() => {
    if (!uid) return
    let live = true
    fetchMyRegistrations(uid).then((r) => live && setRows(r))
    return () => {
      live = false
    }
  }, [uid])
  return rows
}

/** undefined while loading, then every upcoming published run, soonest first ([] for none). */
export function useUpcomingEvents(refreshMs = 30_000) {
  const [events, setEvents] = useState<EventSummary[] | undefined>(undefined)
  useEffect(() => {
    let live = true
    fetchUpcomingEvents()
      .catch(() => []) // first load failed: show "Stay Tuned" rather than stale details
      .then((list) => live && setEvents(list))
    const recheck = async () => {
      const list = await fetchUpcomingEvents().catch(() => undefined) // a failed re-check keeps what's showing
      if (live && list !== undefined) setEvents(list)
    }
    // Instant: Supabase Realtime tells open pages the moment an admin saves a run
    // (e.g. closes registrations). Changes arriving together are fetched once.
    let pending: number | undefined
    const channel = supabase
      .channel(`events-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
        window.clearTimeout(pending)
        pending = window.setTimeout(recheck, 250)
      })
      .subscribe()
    // Backup for a dropped connection, and for the run filling up (other runners'
    // registrations aren't broadcast to visitors).
    const id = window.setInterval(recheck, refreshMs)
    return () => {
      live = false
      window.clearInterval(id)
      window.clearTimeout(pending)
      supabase.removeChannel(channel)
    }
  }, [refreshMs])
  return events
}

/**
 * Of these runs, the ones where attendance was taken (an admin checked someone in), so Past events
 * can tell "you missed out" from "we didn't take attendance". Empty if the check fails or the
 * migration (20261210090000) hasn't been run, so nobody is wrongly told they missed a run.
 */
export async function fetchAttendanceTaken(eventIds: string[]): Promise<Set<string>> {
  if (!eventIds.length) return new Set()
  const { data, error } = await supabase.rpc('attendance_taken', { p_events: eventIds })
  if (error || !Array.isArray(data)) return new Set()
  return new Set(data.map((d) => (typeof d === 'string' ? d : (Object.values(d)[0] as string))))
}
