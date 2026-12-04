import { supabase } from './supabase'
import { newId } from './uuid'

// Visitor analytics for Admin → Analytics (table page_views, migration 20261205110000).
// Anonymous: a random id per browser, the page, the device type and the site the visitor
// came from. Never sent from localhost (your own testing) or for admins.

const ID_KEY = '7am-visitor-id'
const SOURCE_KEY = '7am-visit-source'

function visitorId(): string {
  try {
    const known = localStorage.getItem(ID_KEY)
    if (known) return known
    const id = newId()
    localStorage.setItem(ID_KEY, id)
    return id
  } catch {
    return newId() // storage blocked (private mode): counts as a new visitor
  }
}

const device = (): 'mobile' | 'tablet' | 'desktop' => (innerWidth < 768 ? 'mobile' : innerWidth < 1024 ? 'tablet' : 'desktop')

/** Where this visit came from (e.g. "instagram.com"), remembered for the whole visit; null = typed or bookmarked. */
function source(): string | null {
  try {
    const kept = sessionStorage.getItem(SOURCE_KEY)
    if (kept !== null) return kept || null
    let host = ''
    if (document.referrer) {
      const r = new URL(document.referrer)
      if (r.host !== location.host) host = r.hostname.replace(/^www\./, '').replace(/^(l|lm|m)\.(?=(instagram|facebook)\.com$)/, '')
    }
    sessionStorage.setItem(SOURCE_KEY, host)
    return host || null
  } catch {
    return null
  }
}

const GEO_KEY = '7am-visit-geo'
type Geo = { city: string | null; region: string | null; country: string | null }
const NO_GEO: Geo = { city: null, region: null, country: null }
let geoRequest: Promise<Geo> | null = null

/**
 * The visitor's approximate city / state / country, from the free GeoJS service (the browser
 * asks for its own location). Once per visit; only the three names are kept — not the IP
 * address or coordinates GeoJS also returns. Any failure (blocked, offline, slow) → unknown.
 */
function visitGeo(): Promise<Geo> {
  try {
    const kept = sessionStorage.getItem(GEO_KEY)
    if (kept) return Promise.resolve(JSON.parse(kept) as Geo)
  } catch {
    // storage blocked: just ask again
  }
  geoRequest ??= (async () => {
    try {
      const ctrl = new AbortController()
      const timer = window.setTimeout(() => ctrl.abort(), 3000)
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: ctrl.signal })
      window.clearTimeout(timer)
      if (!res.ok) return NO_GEO
      const d = (await res.json()) as Record<string, unknown>
      const name = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null)
      const geo: Geo = { city: name(d.city), region: name(d.region), country: name(d.country) }
      try {
        sessionStorage.setItem(GEO_KEY, JSON.stringify(geo))
      } catch {
        // fine: it's only a cache
      }
      return geo
    } catch {
      return NO_GEO
    }
  })()
  return geoRequest
}

const isLocal = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.hostname.endsWith('.local')

let last = { path: '', at: 0 }

/** Records one view of `path`. Silent on failure: analytics must never break the site. */
export function trackPageView(path: string, isAdmin: boolean) {
  if (isAdmin || isLocal()) return
  // The same page twice within a few seconds (a re-render, a redirect back) is one view.
  const now = Date.now()
  if (last.path === path && now - last.at < 5000) return
  last = { path, at: now }
  // Read these now (the page may change while the location lookup is in flight).
  const row = { visitor_id: visitorId(), path: path.slice(0, 200), referrer_host: source(), device: device() }
  void visitGeo()
    .then(async (geo) => {
      if (!geo.country) return supabase.from('page_views').insert(row)
      const { error } = await supabase.from('page_views').insert({ ...row, ...geo })
      // Before the location migration the columns don't exist: still count the visit.
      if (error) await supabase.from('page_views').insert(row)
    })
    .catch(() => {}) // never let counting a visit break the page
}

export interface AnalyticsSummary {
  days: number
  views: number
  visitors: number
  today_views: number
  today_visitors: number
  all_time_visitors: number
  daily: { day: string; views: number; visitors: number }[]
  pages: { path: string; views: number; visitors: number }[]
  devices: { device: 'mobile' | 'tablet' | 'desktop'; visitors: number }[]
  sources: { source: string; visitors: number }[]
  /** Missing until the location migration (20261205130000) has been run. */
  locations?: { city: string | null; region: string | null; country: string | null; visitors: number }[]
  located_visitors?: number
}

/** Admins only (the database refuses everyone else). null if it couldn't be loaded. */
export async function fetchAnalytics(days: number): Promise<AnalyticsSummary | null> {
  const { data, error } = await supabase.rpc('analytics_summary', { p_days: days })
  return error || !data ? null : (data as AnalyticsSummary)
}
