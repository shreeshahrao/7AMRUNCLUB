import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export interface ProfileExtras {
  dob: string | null // YYYY-MM-DD
  location: string | null
  emergencyContact: string | null
  avatarUrl: string | null // short-lived signed URL; the avatars bucket is private
}

type SaveResult = { ok: true } | { ok: false; error: 'not-migrated' | 'upload' | 'network' }

export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const AVATAR_MAX_BYTES = 1024 * 1024 // 1 MB, matching the avatars bucket's limit

/** Whole years between dob and today. */
export function ageFrom(dob: string) {
  const d = new Date(`${dob}T00:00:00`)
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) age--
  return age
}

async function fetchExtras(uid: string): Promise<ProfileExtras> {
  // select('*') so this still works before the dob/location migration has been run.
  const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
  const path = (data?.avatar_path as string | null) ?? null
  const avatarUrl = path ? ((await supabase.storage.from('avatars').createSignedUrl(path, 60 * 60)).data?.signedUrl ?? null) : null
  return { dob: data?.dob ?? null, location: data?.location ?? null, emergencyContact: data?.emergency_contact ?? null, avatarUrl }
}

/** undefined while loading. reload() re-reads after a save. */
export function useProfileExtras(uid: string | undefined) {
  const [extras, setExtras] = useState<ProfileExtras | undefined>(undefined)
  const reload = useCallback(() => {
    if (uid) fetchExtras(uid).then(setExtras)
  }, [uid])
  useEffect(reload, [reload])
  return { extras, reload }
}

export interface ProfileInput {
  fullName: string
  phone: string
  age: number
  dob: string | null
  location: string | null
  emergencyContact: string | null
  photo: File | null
}

/** Uploads the photo (if any) to avatars/{uid}/avatar, then saves every editable detail. Email is never changed here. */
export async function saveProfile(uid: string, input: ProfileInput): Promise<SaveResult> {
  // Columns from the first migration, so they save even before the dob/location one has run.
  const core: Record<string, unknown> = {
    full_name: input.fullName.trim(),
    phone: input.phone,
    age: input.dob ? ageFrom(input.dob) : input.age,
  }

  if (input.photo) {
    const path = `${uid}/avatar`
    const { error } = await supabase.storage.from('avatars').upload(path, input.photo, { upsert: true, contentType: input.photo.type })
    if (error) return { ok: false, error: 'upload' }
    core.avatar_path = path
  }

  const { error } = await supabase
    .from('profiles')
    .update({ ...core, dob: input.dob, location: input.location, emergency_contact: input.emergencyContact })
    .eq('id', uid)
  if (!error) return { ok: true }
  // 42703 / PGRST204: the dob/location/emergency columns don't exist yet. Save the rest.
  if (error.code === '42703' || error.code === 'PGRST204') {
    const retry = await supabase.from('profiles').update(core).eq('id', uid)
    return retry.error ? { ok: false, error: 'network' } : { ok: false, error: 'not-migrated' }
  }
  return { ok: false, error: 'network' }
}
