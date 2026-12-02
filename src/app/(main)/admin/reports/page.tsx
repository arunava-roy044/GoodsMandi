'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { timeAgo, errorMessage } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';
import ReportEvidence, { type ReportChatMessage } from '@/components/admin/ReportEvidence';

type Report = {
  id: string;
  reporter_id: string | null;
  reported_user_id: string;
  reported_listing_id: string | null;
  category: string;
  description: string;
  status: 'pending' | 'confirmed' | 'dismissed';
  created_at: string;
  reported_message_id: string | null;
  from_chat: boolean;
  evidence_paths: string[];
  chat_context: ReportChatMessage[] | null;
  reporter: { name: string } | null;
  reported: { name: string; warning_count: number; banned: boolean };
};

type FlaggedListing = {
  id: string;
  title: string;
  description: string | null;
  created_at: string;
  seller_id: string;
  seller: { name: string } | null;
};

export default function AdminDashboard() {
  const [reports, setReports] = useState<Report[]>([]);
  const [flagged, setFlagged] = useState<FlaggedListing[]>([]);
  const [activeTab, setActiveTab] = useState<'pending' | 'confirmed' | 'dismissed'>('pending');
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  // The report whose "Send message" box is open, and what's typed in it
  const [messageFor, setMessageFor] = useState<string | null>(null);
  const [messageText, setMessageText] = useState('');
  
  const router = useRouter();
  const { showToast } = useToast();
  const [supabase] = useState(() => createClient());

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('reports')
        .select(`
          id,
          reporter_id,
          reported_user_id,
          reported_listing_id,
          category,
          description,
          status,
          created_at,
          reported_message_id,
          from_chat,
          evidence_paths,
          chat_context,
          reporter:profiles!reporter_id(name),
          reported:profiles!reported_user_id(name, warning_count, banned)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setReports((data as unknown as Report[]) || []);

      // Active listings the database flagged for prohibited words
      const { data: flaggedData, error: flaggedError } = await supabase
        .from('listings')
        .select('id, title, description, created_at, seller_id, seller:profiles!seller_id(name)')
        .eq('status', 'active')
        .eq('flagged', true)
        .order('created_at', { ascending: false })
        .limit(50);
      if (flaggedError) throw flaggedError;
      setFlagged((flaggedData as unknown as FlaggedListing[]) || []);
    } catch (err) {
      console.error('Error fetching reports:', errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    async function checkAdminAndFetch() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          router.push('/login?next=/admin/reports');
          return;
        }

        // is_admin isn't readable on profiles; the database answers for the caller
        const { data: isAdmin } = await supabase.rpc('is_admin');

        if (isAdmin !== true) {
          router.push('/listings');
          return;
        }

        fetchReports();
      } catch (err) {
        console.error('Error in admin init:', errorMessage(err));
        router.push('/');
      }
    }

    checkAdminAndFetch();
  }, [router, supabase, fetchReports]);

  const handleAction = async (reportId: string, reportedUserId: string, action: 'confirmed' | 'dismissed') => {
    setProcessingId(reportId);
    try {
      // 1. Update report status
      const { error: updateError } = await supabase
        .from('reports')
        .update({ status: action })
        .eq('id', reportId);

      if (updateError) throw updateError;

      // The database trigger on reports increments warning_count (and bans at 3)

      // Update local state
      setReports(prev => prev.map(r => 
        r.id === reportId 
          ? { 
              ...r, 
              status: action,
              reported: {
                ...r.reported,
                warning_count: action === 'confirmed' ? r.reported.warning_count + 1 : r.reported.warning_count
              }
            } 
          : r
      ));
    } catch (err) {
      console.error(`Error processing action ${action}:`, err);
      showToast(errorMessage(err, 'Failed to process action. Please try again.'), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  // Moderation actions run as database functions that check admin rights and log to admin_actions
  const runModeration = async (
    key: string,
    fn: 'admin_set_ban' | 'admin_reset_warnings' | 'admin_remove_listing' | 'admin_clear_flag',
    args: Record<string, unknown>,
    confirmText: string,
    done: string
  ) => {
    if (!window.confirm(confirmText)) return;
    setProcessingId(key);
    try {
      const { error } = await supabase.rpc(fn, args);
      if (error) throw error;
      showToast(done, 'success');
      await fetchReports();
    } catch (err) {
      showToast(errorMessage(err, 'That didn\'t work. Please try again.'), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  // A note to the reported student that arrives in their notifications. No warning, no ban.
  const sendMessage = async (report: Report) => {
    const text = messageText.trim();
    if (!text) {
      showToast('Write a message first.', 'error');
      return;
    }
    setProcessingId(`${report.id}:message`);
    try {
      const { error } = await supabase.rpc('admin_send_message', {
        p_target: report.reported_user_id,
        p_message: text,
        p_listing: report.reported_listing_id,
      });
      if (error) throw error;
      showToast(`Message sent to ${report.reported?.name || 'the student'}`, 'success');
      setMessageFor(null);
      setMessageText('');
    } catch (err) {
      showToast(errorMessage(err, "Couldn't send the message. Please try again."), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const openMessage = (report: Report) => {
    if (messageFor === report.id) {
      setMessageFor(null);
      return;
    }
    setMessageFor(report.id);
    setMessageText(
      report.reported_listing_id
        ? 'Hi, a student reported one of your listings. Please check that it follows the GoodsMandi rules and update it if needed.'
        : 'Hi, a student reported your account. Please make sure you follow the GoodsMandi rules.'
    );
  };

  const filteredReports = reports.filter(r => r.status === activeTab);
  
  const stats = {
    pending: reports.filter(r => r.status === 'pending').length,
    confirmed: reports.filter(r => r.status === 'confirmed').length,
    dismissed: reports.filter(r => r.status === 'dismissed').length,
  };

  if (loading) {
    return (
      <div>
        <div className="glass-card skeleton h-32 w-full rounded-lg mb-8"></div>
        <div className="space-y-4">
          {[1,2,3].map(i => <div key={i} className="glass-card skeleton h-24 w-full rounded-lg"></div>)}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Reports</h2>
          <p className="text-slate-600 dark:text-slate-400 mt-1">Reports from students, and listings flagged for prohibited words.</p>
        </div>

        <div className="flex gap-4">
          <div className="glass-card px-4 py-2 rounded-lg text-center">
            <div className="text-xl font-bold text-amber-600 dark:text-amber-400">{stats.pending}</div>
            <div className="text-xs text-slate-600 dark:text-slate-400 font-semibold">Pending</div>
          </div>
          <div className="glass-card px-4 py-2 rounded-lg text-center">
            <div className="text-xl font-bold text-red-600 dark:text-red-400">{stats.confirmed}</div>
            <div className="text-xs text-slate-600 dark:text-slate-400 font-semibold">Confirmed</div>
          </div>
        </div>
      </div>

      {flagged.length > 0 && (
        <section className="mb-8" aria-labelledby="flagged-heading">
          <h2 id="flagged-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Flagged listings <span className="text-sm font-normal text-slate-600 dark:text-slate-400">({flagged.length})</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">These mention words on the prohibited list. They are live until you act.</p>
          <ul className="space-y-3">
            {flagged.map((listing) => (
              <li key={listing.id} className="glass-card rounded-lg p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link href={`/listings/${listing.id}`} className="font-medium text-brand-600 dark:text-brand-400 hover:underline break-words">
                    {listing.title}
                  </Link>
                  {listing.description && <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{listing.description}</p>}
                  <p className="text-xs text-slate-500 mt-1">
                    {listing.seller?.name || 'Unknown'} · {timeAgo(listing.created_at)}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!!processingId}
                    onClick={() => runModeration(
                      `${listing.id}:remove`,
                      'admin_remove_listing',
                      { target_listing: listing.id, reason: 'Prohibited item' },
                      'Take this listing down?',
                      'Listing removed'
                    )}
                    className="btn-danger text-xs px-3 py-1.5"
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    disabled={!!processingId}
                    onClick={() => runModeration(
                      `${listing.id}:clear`,
                      'admin_clear_flag',
                      { target_listing: listing.id },
                      'Mark this listing as fine? The flag will be cleared.',
                      'Flag cleared'
                    )}
                    className="btn-ghost text-xs px-3 py-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    It&apos;s fine
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 mb-6 p-1 bg-slate-50 dark:bg-slate-800/50 rounded-lg w-fit max-w-full">
        {(['pending', 'confirmed', 'dismissed'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab 
                ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' 
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
            <span className={`ml-2 text-xs py-0.5 px-2 rounded-full ${
              activeTab === tab ? 'bg-slate-300 dark:bg-slate-600 text-slate-800 dark:text-slate-200' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
            }`}>
              {stats[tab]}
            </span>
          </button>
        ))}
      </div>

      {/* Reports List */}
      <div className="space-y-4">
        {filteredReports.length === 0 ? (
          <div className="glass-card p-12 text-center rounded-lg">
            <svg className="w-16 h-16 text-slate-500 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            <h3 className="text-xl font-semibold text-slate-700 dark:text-slate-300 mb-2">No {activeTab} reports</h3>
            <p className="text-slate-500">{activeTab === 'pending' ? 'Nothing to review right now.' : `No ${activeTab} reports yet.`}</p>
          </div>
        ) : (
          filteredReports.map((report) => (
            <div key={report.id} className="glass-card rounded-lg p-6 border-l-4 border-l-transparent hover:border-l-brand-500">
              <div className="flex flex-col lg:flex-row gap-6">
                
                {/* Info Column */}
                <div className="flex-1 space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="badge-danger font-medium">{report.category}</span>
                    {(report.reported_message_id || report.from_chat) && (
                      <span className="badge-neutral">{report.reported_message_id ? 'Chat message' : 'Whole chat'}</span>
                    )}
                    <span className="text-sm text-slate-600 dark:text-slate-400">{timeAgo(report.created_at)}</span>
                    {report.reported_listing_id && (
                      <Link href={`/listings/${report.reported_listing_id}`} className="text-sm text-brand-600 dark:text-brand-400 hover:underline">
                        View listing
                      </Link>
                    )}
                  </div>
                  
                  <div className="bg-white/80 dark:bg-slate-900/50 p-4 rounded-lg border border-slate-200 dark:border-slate-700/50">
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{report.description}</p>
                  </div>
                  
                  <ReportEvidence
                    chatContext={report.chat_context}
                    evidencePaths={report.evidence_paths ?? []}
                    reporterName={report.reporter?.name || 'Reporter'}
                    reportedName={report.reported?.name || 'Reported person'}
                  />

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">Reporter:</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">{report.reporter?.name || 'a deleted account'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">Reported User:</span>
                      <Link href={`/profile/${report.reported_user_id}`} className="font-medium text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1">
                        {report.reported?.name || 'Unknown'}
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                      </Link>
                      {report.reported && (
                        <span className={`ml-2 px-2 py-0.5 rounded text-xs font-semibold ${
                          report.reported.warning_count >= 2 ? 'bg-red-500/20 text-red-600 dark:text-red-400' : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                        }`}>
                          Warnings: {report.reported.warning_count}/3
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!!processingId}
                      onClick={() => openMessage(report)}
                      aria-expanded={messageFor === report.id}
                      className="inline-flex items-center gap-1.5 rounded-md border border-brand-300 dark:border-brand-500/40 bg-brand-50 dark:bg-brand-500/10 px-3 py-1.5 text-xs font-medium text-brand-700 dark:text-brand-300 hover:bg-brand-100 dark:hover:bg-brand-500/20 disabled:opacity-50"
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                      Send message
                    </button>
                    {report.reported_listing_id && (
                      <button
                        type="button"
                        disabled={!!processingId}
                        onClick={() => runModeration(
                          `${report.id}:remove`,
                          'admin_remove_listing',
                          { target_listing: report.reported_listing_id, reason: `Report ${report.id}` },
                          'Take this listing down? It will be marked as removed.',
                          'Listing removed'
                        )}
                        className="btn-ghost text-xs px-3 py-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        Remove listing
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!!processingId}
                      onClick={() => runModeration(
                        `${report.id}:ban`,
                        'admin_set_ban',
                        { target: report.reported_user_id, ban: !report.reported?.banned, reason: `Report ${report.id}` },
                        report.reported?.banned ? 'Unban this user?' : 'Ban this user? They will not be able to list, offer, chat, rate or report.',
                        report.reported?.banned ? 'User unbanned' : 'User banned'
                      )}
                      className="btn-ghost text-xs px-3 py-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      {report.reported?.banned ? 'Unban user' : 'Ban user'}
                    </button>
                    {(report.reported?.warning_count ?? 0) > 0 && (
                      <button
                        type="button"
                        disabled={!!processingId}
                        onClick={() => runModeration(
                          `${report.id}:reset`,
                          'admin_reset_warnings',
                          { target: report.reported_user_id, reason: `Report ${report.id}` },
                          'Reset this user\'s warnings to 0?',
                          'Warnings reset'
                        )}
                        className="btn-ghost text-xs px-3 py-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        Reset warnings
                      </button>
                    )}
                  </div>

                  {messageFor === report.id && (
                    <div className="rounded-lg border border-brand-200 dark:border-brand-500/30 bg-brand-50/60 dark:bg-brand-500/[0.06] p-3 space-y-2">
                      <label htmlFor={`msg-${report.id}`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Message to {report.reported?.name || 'this student'}. It shows up in their notifications, from &quot;the GoodsMandi team&quot;.
                      </label>
                      <textarea
                        id={`msg-${report.id}`}
                        rows={3}
                        maxLength={1000}
                        value={messageText}
                        onChange={(e) => setMessageText(e.target.value)}
                        className="input-field resize-y text-sm"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button type="button" onClick={() => setMessageFor(null)} className="btn-ghost px-3 py-1.5 text-xs">
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => sendMessage(report)}
                          disabled={!!processingId || !messageText.trim()}
                          className="btn-primary px-3 py-1.5 text-xs"
                        >
                          {processingId === `${report.id}:message` ? 'Sending...' : 'Send'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions Column */}
                {activeTab === 'pending' && (
                  <div className="lg:w-48 flex lg:flex-col gap-3 justify-center lg:justify-start lg:border-l lg:border-slate-200 dark:lg:border-slate-700/50 lg:pl-6">
                    <button 
                      onClick={() => handleAction(report.id, report.reported_user_id, 'confirmed')}
                      disabled={!!processingId}
                      className="btn-danger w-full flex justify-center items-center gap-2"
                    >
                      {processingId === report.id ? (
                        <span className="w-4 h-4 border-2 border-red-200 dark:border-white/30 border-t-red-600 dark:border-t-white rounded-full animate-spin"></span>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                          Confirm & Warn
                        </>
                      )}
                    </button>
                    <button 
                      onClick={() => handleAction(report.id, report.reported_user_id, 'dismissed')}
                      disabled={!!processingId}
                      className="btn-ghost w-full hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white"
                    >
                      Dismiss Report
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
