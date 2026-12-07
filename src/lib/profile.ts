import { useCallback, useEffect, useState } from 'react'
import { googlePhotoOf, reloadSession } from './session'
import { supabase } from './supabase'

export type Gender = 'male' | 'female' | 'other'
export const GENDERS: { value: Gender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
]
export const genderLabel = (g: Gender | null) => GENDERS.find((x) => x.value === g)?.label ?? null

export interface ProfileExtras {
  dob: string | null // YYYY-MM-DD
  gender: Gender | null
  location: string | null
  emergencyContact: string | null
  /** Photo uploaded in Edit profile (short-lived signed URL; the bucket is private), else the Google photo. */
  avatarUrl: string | null
  hasUploadedPhoto: boolean
}

type SaveResult = { ok: true } | { ok: false; error: 'not-migrated' | 'upload' | 'network' }

export const MIN_AGE = 16
export const MAX_AGE = 90
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const AVATAR_MAX_BYTES = 1024 * 1024 // 1 MB, matching the avatars bucket's limit (checked after cropping)
export const AVATAR_PICK_MAX_BYTES = 10 * 1024 * 1024 // originals; cropping shrinks them to well under 1 MB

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
  const uploaded = path ? ((await supabase.storage.from('avatars').createSignedUrl(path, 60 * 60)).data?.signedUrl ?? null) : null
  // Straight from the sign-in, so it shows even before the google_photo migration.
  const user = (await supabase.auth.getSession()).data.session?.user
  const google = (user ? googlePhotoOf(user) : null) ?? (data?.google_photo_url as string | undefined) ?? null
  return {
    dob: data?.dob ?? null,
    gender: (data?.gender as Gender | null) ?? null,
    location: data?.location ?? null,
    emergencyContact: data?.emergency_contact ?? null,
    avatarUrl: uploaded ?? google,
    hasUploadedPhoto: !!uploaded,
  }
}

// After any save, everything showing the runner's details re-reads: every useProfileExtras on
// screen (Profile page, popups) and the session (name, phone, age: nav, Register, race pass).
// So details saved in one place (Edit profile, the first-sign-in popup) show at once everywhere.
const extrasListeners = new Set<() => void>()
const profileChanged = () => {
  extrasListeners.forEach((l) => l())
  void reloadSession()
}

/** undefined while loading. reload() re-reads after a save. */
export function useProfileExtras(uid: string | undefined) {
  const [extras, setExtras] = useState<ProfileExtras | undefined>(undefined)
  const reload = useCallback(() => {
    if (uid) fetchExtras(uid).then(setExtras)
  }, [uid])
  useEffect(reload, [reload])
  useEffect(() => {
    extrasListeners.add(reload)
    return () => void extrasListeners.delete(reload)
  }, [reload])
  return { extras, reload }
}

export interface ProfileInput {
  fullName: string
  phone: string
  dob: string // age is worked out from it
  gender: Gender | null
  location: string | null
  emergencyContact: string | null
  /** A new photo from Edit profile; null keeps the current one. */
  photo?: File | null
}

/** Saves every editable detail, uploading a new photo first if there is one. Email is never changed. */
export async function saveProfile(uid: string, input: ProfileInput): Promise<SaveResult> {
  // Columns from the first migration, so they save even before the dob/location one has run.
  const core: Record<string, unknown> = { full_name: input.fullName.trim(), phone: input.phone, age: ageFrom(input.dob) }

  if (input.photo) {
    const path = `${uid}/avatar`
    const { error } = await supabase.storage.from('avatars').upload(path, input.photo, { upsert: true, contentType: input.photo.type })
    if (error) return { ok: false, error: 'upload' }
    core.avatar_path = path
  }

  const { error } = await supabase
    .from('profiles')
    .update({ ...core, dob: input.dob, gender: input.gender, location: input.location, emergency_contact: input.emergencyContact })
    .eq('id', uid)
  if (!error) {
    profileChanged()
    return { ok: true }
  }
  // 42703 / PGRST204: a newer column (dob, gender, location, emergency) doesn't exist yet. Save the rest.
  if (error.code === '42703' || error.code === 'PGRST204') {
    const retry = await supabase.from('profiles').update(core).eq('id', uid)
    return retry.error ? { ok: false, error: 'network' } : { ok: false, error: 'not-migrated' }
  }
  return { ok: false, error: 'network' }
}
