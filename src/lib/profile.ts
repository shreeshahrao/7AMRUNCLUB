import { useCallback, useEffect, useState } from 'react'
import { googlePhotoOf } from './session'
import { supabase } from './supabase'

export interface ProfileExtras {
  dob: string | null // YYYY-MM-DD
  location: string | null
  emergencyContact: string | null
  /** The runner's Google account photo; there is no uploading. */
  avatarUrl: string | null
}

type SaveResult = { ok: true } | { ok: false; error: 'not-migrated' | 'network' }

export const MIN_AGE = 16
export const MAX_AGE = 90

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
  // Straight from the sign-in, so it shows even before the google_photo migration.
  const user = (await supabase.auth.getSession()).data.session?.user
  return {
    dob: data?.dob ?? null,
    location: data?.location ?? null,
    emergencyContact: data?.emergency_contact ?? null,
    avatarUrl: (user ? googlePhotoOf(user) : null) ?? (data?.google_photo_url as string | undefined) ?? null,
  }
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
  dob: string // age is worked out from it
  location: string | null
  emergencyContact: string | null
}

/** Saves every editable detail. Email and photo are never changed here. */
export async function saveProfile(uid: string, input: ProfileInput): Promise<SaveResult> {
  // Columns from the first migration, so they save even before the dob/location one has run.
  const core = { full_name: input.fullName.trim(), phone: input.phone, age: ageFrom(input.dob) }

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
