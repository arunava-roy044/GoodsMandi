'use client';

// "My reports": what happened to the reports you sent.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { errorMessage, timeAgo } from '@/lib/utils';

type MyReport = {
  id: string;
  category: string;
  description: string | null;
  status: 'pending' | 'confirmed' | 'dismissed';
  created_at: string;
  reported_listing_id: string | null;
  reported_message_id: string | null;
  from_chat: boolean;
  reported: { name: string | null } | null;
};

const STATUS: Record<MyReport['status'], { label: string; badge: string; note: string }> = {
  pending: {
    label: 'Received',
    badge: 'badge-info',
    note: 'A moderator will look at it. You will get a notification when it has been reviewed.',
  },
  confirmed: {
    label: 'Action taken',
    badge: 'badge-success',
    note: 'A moderator reviewed it and acted. Thank you for helping keep GoodsMandi safe.',
  },
  dismissed: {
    label: 'No action needed',
    badge: 'badge-neutral',
    note: 'A moderator reviewed it and did not find a reason to act. You can report again if something new happens.',
  },
};

function whatWasReported(r: MyReport): string {
  if (r.reported_message_id) return 'A chat message';
  if (r.from_chat) return 'A chat';
  if (r.reported_listing_id) return 'A listing';
  return 'A person';
}

export default function MyReportsPage() {
  const [reports, setReports] = useState<MyReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) return;
        const { data, error: dbError } = await supabase
          .from('reports')
          .select('id, category, description, status, created_at, reported_listing_id, reported_message_id, from_chat, reported:profiles!reported_user_id(name)')
          .eq('reporter_id', userData.user.id)
          .order('created_at', { ascending: false })
          .limit(100);
        if (dbError) throw dbError;
        if (!cancelled) setReports((data as unknown as MyReport[]) ?? []);
      } catch (err) {
        if (!cancelled) setError(errorMessage(err, "Couldn't load your reports."));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <Link href="/profile/settings" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          Settings
        </Link>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white mb-1">My reports</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          The reports you sent, and what happened to them. To report something, use the Report button on a listing, a chat or a message.
        </p>
      </div>

      {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}

      {reports === null && !error && (
        <div className="space-y-3" aria-busy="true">
          <div className="skeleton h-24 w-full" />
          <div className="skeleton h-24 w-full" />
        </div>
      )}

      {reports && reports.length === 0 && (
        <div className="glass-card p-8 text-center">
          <p className="text-slate-700 dark:text-slate-300">You haven&apos;t sent any reports.</p>
        </div>
      )}

      {reports && reports.length > 0 && (
        <ul className="space-y-3">
          {reports.map((r) => {
            const status = STATUS[r.status];
            return (
              <li key={r.id} className="glass-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {whatWasReported(r)}: {r.category}
                  </span>
                  <span className={status.badge}>{status.label}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  About {r.reported?.name || 'a student'} · sent {timeAgo(r.created_at)}
                  {r.reported_listing_id && (
                    <>
                      {' · '}
                      <Link href={`/listings/${r.reported_listing_id}`} className="text-brand-600 dark:text-brand-400 hover:underline">
                        View listing
                      </Link>
                    </>
                  )}
                </p>
                {r.description && (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{r.description}</p>
                )}
                <p className="mt-2 text-xs text-slate-500">{status.note}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
