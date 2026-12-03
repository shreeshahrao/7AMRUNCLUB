import { useEffect, useState } from 'react'
import { stayTunedCover, type Distance, type EventSummary, type Highlight } from '../data/site'
import { supabase } from './supabase'

/** Today as YYYY-MM-DD in the visitor's own time zone. */
function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const publicMediaUrl = (path: string) => supabase.storage.from('public-media').getPublicUrl(path).data.publicUrl

/**
 * The next run the admin has published (today or later), or null when there is none.
 * Any failure also returns null, so visitors see "Stay Tuned" rather than stale details.
 */
export async function fetchUpcomingEvent(): Promise<EventSummary | null> {
  // select('*') keeps this working even before the highlights migration has been run.
  const { data: e, error } = await supabase
    .from('events')
    .select('*')
    .eq('status', 'published')
    .gte('event_date', today())
    .order('event_date')
    .order('start_time')
    .limit(1)
    .maybeSingle()
  if (error || !e) return null

  const { data: counts } = await supabase.rpc('event_counts', { p_event: e.id })
  const highlights = ((e.highlights ?? []) as Highlight[]).filter((h) => h?.title?.trim())
  return {
    batch: e.batch_no,
    title: e.title,
    date: e.event_date,
    startTime: String(e.start_time).slice(0, 5),
    meetingPoint: e.meeting_point,
    distances: e.distances as Distance[],
    feeInr: e.fee_inr,
    cover: e.cover_path ? publicMediaUrl(e.cover_path) : stayTunedCover,
    registered: Number(counts?.[0]?.registered ?? 0),
    maxRunners: e.max_runners,
    highlights,
  }
}

/** undefined while loading, then the published run or null. */
export function useUpcomingEvent() {
  const [event, setEvent] = useState<EventSummary | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    fetchUpcomingEvent().then((e) => live && setEvent(e))
    return () => {
      live = false
    }
  }, [])
  return event
}
