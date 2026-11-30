'use client'

// The bell in the navbar. Opens a pop-up list of notifications on the current page
// instead of going to /notifications. Opening it marks everything as read.

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { errorMessage, timeAgo } from '@/lib/utils'
import { NOTIFICATION_COLUMNS, notificationHref, notificationText, type AppNotification } from '@/lib/notifications'

const PANEL_SIZE = 30

export default function NotificationsBell({ unread, onOpen }: { unread: number; onOpen?: () => void }) {
  const [supabase] = useState(() => createClient())
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  // Close on a click outside or on Escape
  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const load = async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select(NOTIFICATION_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(PANEL_SIZE)
      if (error) throw error
      setItems((data as unknown as AppNotification[]) ?? [])

      // Seen now: clear the badge. The list keeps showing which ones were new.
      if ((data ?? []).some((n) => !n.read_at)) {
        await supabase.rpc('mark_notifications_read')
        window.dispatchEvent(new Event('notifications-read'))
      }
    } catch (err) {
      setLoadError(errorMessage(err, "Couldn't load your notifications."))
    } finally {
      setLoading(false)
    }
  }

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) {
      onOpen?.()
      load()
    }
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications"
        className={`relative h-8 w-8 shrink-0 rounded-full flex items-center justify-center border transition-colors ${
          open
            ? 'border-emerald-500 dark:border-emerald-400 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-500'
        }`}
      >
        <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-red-500 px-1 text-[11px] font-semibold leading-[18px] text-white text-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-2 top-16 z-[60] mt-1 md:absolute md:inset-x-auto md:right-0 md:top-full md:mt-2 md:w-96 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl dark:shadow-black/40"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200"
              aria-label="Close notifications"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="max-h-[min(70vh,28rem)] overflow-y-auto">
            {loading && items.length === 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800" aria-busy="true">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-2 p-4">
                    <div className="skeleton h-4 w-3/4" />
                    <div className="skeleton h-3 w-1/4" />
                  </div>
                ))}
              </div>
            ) : loadError ? (
              <div className="px-4 py-8 text-center text-sm">
                <p className="text-slate-700 dark:text-slate-300">Couldn&apos;t load your notifications.</p>
                <button type="button" onClick={load} className="btn-secondary mt-3 px-3 py-1.5 text-sm">
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium text-slate-900 dark:text-white">Nothing yet</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Offers on your items, accepted offers and new messages show up here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {items.map((n) => (
                  <li key={n.id}>
                    <Link
                      href={notificationHref(n)}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-emerald-500 dark:bg-emerald-400'}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${n.read_at ? 'text-slate-700 dark:text-slate-300' : 'text-slate-900 dark:text-white font-medium'}`}>
                          {notificationText(n)}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {!n.read_at && <span className="sr-only">New. </span>}
                          {timeAgo(n.created_at)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
