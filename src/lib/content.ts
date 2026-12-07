import { useEffect, useState } from 'react'
import {
  galleryCarousel,
  galleryPhotos,
  heroPhotos,
  homeCarousel,
  loginPhotos,
  previousEvents as bundledPreviousEvents,
  type Distance,
  type EventSummary,
  type Photo,
} from '../data/site'
import { supabase } from './supabase'
import { newId } from './uuid'

// ---------------------------------------------------------------------------
// Site photos and previous events, edited in Admin → Media (site_photos and
// previous_events tables). The bundled lists in data/site.ts are the fallback
// for before the site_content migration, or when Supabase can't be reached.

export type Slot = 'hero' | 'hero_mobile' | 'home_carousel' | 'gallery_carousel' | 'gallery' | 'login'

export const SLOTS: { key: Slot; label: string; where: string }[] = [
  { key: 'hero', label: 'Home hero', where: 'Full-screen photos behind "7AM Run Club" at the top of Home (tablets and computers)' },
  {
    key: 'hero_mobile',
    label: 'Home hero (phones)',
    where: 'The same top-of-Home photos, on phones only. Tall (portrait) photos fit best. Leave empty and phones use the Home hero photos.',
  },
  { key: 'home_carousel', label: 'Home carousel', where: 'The "Run. Meet. Connect." slider on Home' },
  { key: 'gallery_carousel', label: 'Gallery carousel', where: 'The large slider at the top of Gallery' },
  { key: 'gallery', label: 'Gallery', where: 'The photo grid on Gallery' },
  { key: 'login', label: 'Login slides', where: 'The photo panel beside the Login form' },
]

const BUNDLED: Record<Slot, Photo[]> = {
  hero: heroPhotos,
  hero_mobile: [], // none bundled: phones fall back to the Home hero photos
  home_carousel: homeCarousel,
  gallery_carousel: galleryCarousel,
  gallery: galleryPhotos,
  login: loginPhotos,
}

export interface SitePhoto extends Photo {
  id: string
  slot: Slot
  storagePath: string | null
  sort: number
}

export interface PreviousEvent {
  id: string
  batch: number
  title: string
  date: string
  distances: Distance[]
  runners: number
  cover: string
  coverStoragePath: string | null
}

const toSitePhoto = (r: Record<string, unknown>): SitePhoto => ({
  id: r.id as string,
  slot: r.slot as Slot,
  src: r.src as string,
  storagePath: (r.storage_path as string | null) ?? null,
  caption: (r.caption as string) ?? '',
  alt: (r.alt as string) ?? '',
  position: (r.position as string | null) ?? undefined,
  fit: (r.fit as 'cover' | 'contain') ?? 'cover',
  sort: r.sort as number,
})

const toPreviousEvent = (r: Record<string, unknown>): PreviousEvent => ({
  id: r.id as string,
  batch: r.batch as number,
  title: r.title as string,
  date: r.event_date as string,
  distances: r.distances as Distance[],
  runners: r.runners as number,
  cover: r.cover_src as string,
  coverStoragePath: (r.cover_storage_path as string | null) ?? null,
})

/** Shape the Home cards already render. */
export const asEventSummary = (e: PreviousEvent): EventSummary => ({
  batch: e.batch,
  title: e.title,
  date: e.date,
  startTime: '07:00',
  meetingPoint: '',
  distances: e.distances,
  feeInr: 0,
  cover: e.cover,
  registered: e.runners,
  maxRunners: null,
  runners: e.runners,
})

// Last good copy per key, so a returning visitor sees today's photos at once
// rather than the bundled ones flashing first.
const cacheKey = (k: string) => `7am-content:${k}`
function readCache<T>(k: string): T | null {
  try {
    const v = localStorage.getItem(cacheKey(k))
    return v ? (JSON.parse(v) as T) : null
  } catch {
    return null
  }
}
function writeCache(k: string, v: unknown) {
  try {
    localStorage.setItem(cacheKey(k), JSON.stringify(v))
  } catch {
    // storage full or blocked: fine, it's only a speed-up
  }
}

export async function fetchSlot(slot: Slot): Promise<SitePhoto[] | null> {
  const { data, error } = await supabase.from('site_photos').select('*').eq('slot', slot).order('sort').order('created_at')
  return error || !data ? null : data.map(toSitePhoto)
}

export async function fetchPreviousEvents(): Promise<PreviousEvent[] | null> {
  const { data, error } = await supabase.from('previous_events').select('*').order('event_date', { ascending: false })
  return error || !data ? null : data.map(toPreviousEvent)
}

/**
 * Calls onChange whenever an admin edits this table in Admin → Media, so open pages pick
 * the change up straight away (Realtime, migration 20261205090000). Returns the unsubscribe.
 */
function watchTable(table: 'site_photos' | 'previous_events', onChange: () => void) {
  let pending: number | undefined
  const channel = supabase
    .channel(`${table}-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table }, () => {
      window.clearTimeout(pending)
      pending = window.setTimeout(onChange, 300) // a reorder touches several rows: fetch once
    })
    .subscribe()
  return () => {
    window.clearTimeout(pending)
    supabase.removeChannel(channel)
  }
}

/**
 * Photos for one place on the site, from the database (files in Supabase Storage).
 * A returning visitor sees their last copy at once; a first-time visitor waits for the
 * list (loading: true) rather than downloading the bundled copies first. The bundled
 * photos are only the fallback when Supabase can't be reached.
 */
export function useSitePhotoState(slot: Slot): { photos: Photo[]; loading: boolean } {
  const [photos, setPhotos] = useState<Photo[] | undefined>(() => readCache<Photo[]>(slot) ?? undefined)
  useEffect(() => {
    let live = true
    const load = () =>
      fetchSlot(slot).then((rows) => {
        if (!live) return
        if (rows === null) return setPhotos((prev) => prev ?? BUNDLED[slot]) // offline: keep what's showing
        setPhotos(rows)
        writeCache(slot, rows)
      })
    load()
    const stop = watchTable('site_photos', load)
    return () => {
      live = false
      stop()
    }
  }, [slot])
  return { photos: photos ?? [], loading: photos === undefined }
}

export const useSitePhotos = (slot: Slot): Photo[] => useSitePhotoState(slot).photos

/** The "Stay Tuned" card's photo: the first Home carousel photo from Admin → Media. */
export const useStayTunedCover = (): string | undefined => useSitePhotos('home_carousel')[0]?.src

export function usePreviousEvents(): EventSummary[] {
  const [events, setEvents] = useState<EventSummary[] | undefined>(() => readCache<EventSummary[]>('previous') ?? undefined)
  useEffect(() => {
    let live = true
    const load = () =>
      fetchPreviousEvents().then((rows) => {
        if (!live) return
        if (rows === null) return setEvents((prev) => prev ?? bundledPreviousEvents)
        const list = rows.map(asEventSummary)
        setEvents(list)
        writeCache('previous', list)
      })
    load()
    const stop = watchTable('previous_events', load)
    return () => {
      live = false
      stop()
    }
  }, [])
  return events ?? []
}

// ---------------------------------------------------------------------------
// Admin writes

/** Shrinks to 2000px on the long side and re-encodes as JPEG, then uploads to public-media. */
export async function uploadSiteImage(file: File, folder: string): Promise<{ src: string; path: string }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85))
  if (!blob) throw new Error('could not read image')
  const path = `site/${folder}/${newId()}.jpg`
  const { error } = await supabase.storage.from('public-media').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return { src: supabase.storage.from('public-media').getPublicUrl(path).data.publicUrl, path }
}

/** Deletes an uploaded file; bundled /images/… files are left alone. */
async function removeFile(path: string | null) {
  if (path) await supabase.storage.from('public-media').remove([path])
}

export async function addSitePhoto(slot: Slot, file: File, sort: number, details: { caption: string; alt: string }) {
  const { src, path } = await uploadSiteImage(file, slot)
  const { data, error } = await supabase
    .from('site_photos')
    .insert({ slot, src, storage_path: path, caption: details.caption, alt: details.alt, sort })
    .select('*')
    .single()
  if (error) {
    await removeFile(path)
    throw error
  }
  return toSitePhoto(data)
}

export async function updateSitePhoto(
  photo: SitePhoto,
  changes: { caption?: string; alt?: string; position?: string | null; fit?: 'cover' | 'contain'; sort?: number; file?: File },
) {
  const row: Record<string, unknown> = {}
  if (changes.caption !== undefined) row.caption = changes.caption
  if (changes.alt !== undefined) row.alt = changes.alt
  if (changes.position !== undefined) row.position = changes.position
  if (changes.fit !== undefined) row.fit = changes.fit
  if (changes.sort !== undefined) row.sort = changes.sort
  let uploaded: string | null = null
  if (changes.file) {
    const { src, path } = await uploadSiteImage(changes.file, photo.slot)
    row.src = src
    row.storage_path = path
    uploaded = path
  }
  const { data, error } = await supabase.from('site_photos').update(row).eq('id', photo.id).select('*').single()
  if (error) {
    await removeFile(uploaded)
    throw error
  }
  if (uploaded) await removeFile(photo.storagePath) // the replaced file
  return toSitePhoto(data)
}

export async function deleteSitePhoto(photo: SitePhoto) {
  const { error } = await supabase.from('site_photos').delete().eq('id', photo.id)
  if (error) throw error
  await removeFile(photo.storagePath)
}

export async function savePreviousEvent(
  existing: PreviousEvent | null,
  fields: { batch: number; title: string; date: string; distances: Distance[]; runners: number },
  file: File | null,
) {
  const row: Record<string, unknown> = {
    batch: fields.batch,
    title: fields.title.trim(),
    event_date: fields.date,
    distances: fields.distances,
    runners: fields.runners,
  }
  let uploaded: string | null = null
  if (file) {
    const { src, path } = await uploadSiteImage(file, 'previous-events')
    row.cover_src = src
    row.cover_storage_path = path
    uploaded = path
  }
  const query = existing
    ? supabase.from('previous_events').update(row).eq('id', existing.id).select('*').single()
    : supabase.from('previous_events').insert(row).select('*').single()
  const { data, error } = await query
  if (error) {
    await removeFile(uploaded)
    throw error
  }
  if (uploaded && existing) await removeFile(existing.coverStoragePath)
  return toPreviousEvent(data)
}

export async function deletePreviousEvent(e: PreviousEvent) {
  const { error } = await supabase.from('previous_events').delete().eq('id', e.id)
  if (error) throw error
  await removeFile(e.coverStoragePath)
}
