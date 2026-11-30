// Photos in chat. Files live in the private chat-photos bucket (see the
// 20261130120000_chat_photos migration), so they are shown through short-lived signed links.

import type { SupabaseClient } from '@supabase/supabase-js'
import { prepareImage, STORAGE_MAX_BYTES } from '@/lib/images'

export const CHAT_PHOTO_BUCKET = 'chat-photos'
// Longest side in pixels: enough to read a label or see a scratch, small enough for mobile data
export const CHAT_PHOTO_MAX_SIDE = 1600
// A photo sent without a caption carries this text, so chat previews and the text rules still work
export const PHOTO_ONLY_TEXT = '📷 Photo'

const SIGNED_URL_SECONDS = 60 * 60

export function isPhotoOnlyText(text: string): boolean {
  return text === PHOTO_ONLY_TEXT
}

/** Shrinks the photo and uploads it to the sender's own folder. Returns the stored path. */
export async function uploadChatPhoto(
  supabase: SupabaseClient,
  userId: string,
  listingId: string,
  file: File
): Promise<string> {
  const prepared = await prepareImage(file, CHAT_PHOTO_MAX_SIDE)
  if (!['webp', 'jpg', 'jpeg', 'png'].includes(prepared.extension)) {
    throw new Error('That photo type isn\'t supported. Try a JPG or PNG.')
  }
  if (prepared.body.size > STORAGE_MAX_BYTES) {
    throw new Error('That photo is too large to send.')
  }
  const path = `${userId}/${listingId}/${crypto.randomUUID()}.${prepared.extension}`
  const { error } = await supabase.storage
    .from(CHAT_PHOTO_BUCKET)
    .upload(path, prepared.body, { contentType: prepared.contentType, upsert: false })
  if (error) throw error
  return path
}

/** Removes an upload that never became a message (the database refuses anything else) */
export async function discardChatPhoto(supabase: SupabaseClient, path: string): Promise<void> {
  await supabase.storage.from(CHAT_PHOTO_BUCKET).remove([path])
}

const urlCache = new Map<string, { url: string; expiresAt: number }>()

/** A link that works for an hour, reused while it is still fresh */
export async function chatPhotoUrl(supabase: SupabaseClient, path: string): Promise<string | null> {
  const cached = urlCache.get(path)
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.url
  const { data, error } = await supabase.storage.from(CHAT_PHOTO_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)
  if (error || !data?.signedUrl) return null
  urlCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + SIGNED_URL_SECONDS * 1000 })
  return data.signedUrl
}
