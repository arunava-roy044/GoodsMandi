'use client'

// One photo inside a chat bubble. Loads through a signed link; tap to see it full size.

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { chatPhotoUrl } from '@/lib/chatPhotos'

type Props = {
  /** A stored photo (path in the chat-photos bucket) */
  path?: string | null
  /** Or a local preview while it is still being sent */
  localUrl?: string | null
}

export default function ChatPhoto({ path, localUrl }: Props) {
  const [url, setUrl] = useState<string | null>(localUrl ?? null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (localUrl || !path) return
    let cancelled = false
    chatPhotoUrl(createClient(), path).then((signed) => {
      if (cancelled) return
      if (signed) setUrl(signed)
      else setFailed(true)
    })
    return () => {
      cancelled = true
    }
  }, [path, localUrl])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  if (failed) {
    return <div className="mb-1 rounded-lg bg-black/10 dark:bg-white/10 px-3 py-6 text-center text-xs">Photo unavailable</div>
  }
  if (!url) {
    return <div className="mb-1 h-40 w-56 max-w-full animate-pulse rounded-lg bg-black/10 dark:bg-white/10" aria-label="Loading photo" />
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mb-1 block overflow-hidden rounded-lg" aria-label="Open photo">
        {/* eslint-disable-next-line @next/next/no-img-element -- private signed link */}
        <img src={url} alt="Photo in chat" className="max-h-64 w-auto max-w-full object-cover" loading="lazy" />
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Photo"
          onClick={() => setOpen(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- private signed link */}
          <img src={url} alt="Photo in chat" className="max-h-full max-w-full rounded-lg object-contain" />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute right-4 top-4 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"
            aria-label="Close photo"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}
    </>
  )
}
