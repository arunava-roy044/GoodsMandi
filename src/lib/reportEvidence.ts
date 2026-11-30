// Screenshots a person attaches to a report. They live in the private report-evidence bucket
// (see the 20261201120000_reports_v2 migration): only the reporter and admins can open them.

import type { SupabaseClient } from '@supabase/supabase-js'
import { prepareImage, STORAGE_MAX_BYTES } from '@/lib/images'

export const REPORT_EVIDENCE_BUCKET = 'report-evidence'
const MAX_SIDE = 1600

/** Shrinks the photo and uploads it to the reporter's own folder. Returns the stored path. */
export async function uploadReportEvidence(supabase: SupabaseClient, userId: string, file: File): Promise<string> {
  const prepared = await prepareImage(file, MAX_SIDE)
  if (!['webp', 'jpg', 'jpeg', 'png'].includes(prepared.extension)) {
    throw new Error("That photo type isn't supported. Try a JPG or PNG.")
  }
  if (prepared.body.size > STORAGE_MAX_BYTES) throw new Error('That photo is too large.')
  const path = `${userId}/${crypto.randomUUID()}.${prepared.extension}`
  const { error } = await supabase.storage
    .from(REPORT_EVIDENCE_BUCKET)
    .upload(path, prepared.body, { contentType: prepared.contentType, upsert: false })
  if (error) throw error
  return path
}

/** Removes uploads that never became part of a report */
export async function discardReportEvidence(supabase: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length > 0) await supabase.storage.from(REPORT_EVIDENCE_BUCKET).remove(paths)
}

/** One-hour links for the private photos (reporter or admin) */
export async function signedEvidenceUrls(
  supabase: SupabaseClient,
  bucket: string,
  paths: string[]
): Promise<Record<string, string>> {
  if (paths.length === 0) return {}
  const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600)
  const out: Record<string, string> = {}
  for (const row of data ?? []) {
    if (row.path && row.signedUrl) out[row.path] = row.signedUrl
  }
  return out
}
