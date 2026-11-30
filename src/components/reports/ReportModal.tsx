'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { MAX_REPORT_EVIDENCE, REPORT_REASONS, type ReportCategory, type ReportSubject } from '@/lib/constants';
import { errorMessage } from '@/lib/utils';
import { discardReportEvidence, uploadReportEvidence } from '@/lib/reportEvidence';
import { isPhotoOnlyText } from '@/lib/chatPhotos';
import { PHOTO_PICK_MAX_MB } from '@/lib/images';

type ReportModalProps = {
  reportedUserId: string;
  reportedListingId?: string;
  /** What is being reported: a person, a listing, one chat message, or the whole chat */
  subject?: ReportSubject;
  /** For subject "message": the message being reported */
  reportedMessage?: { id: string; text: string; hasPhoto: boolean };
  isOpen: boolean;
  onClose: () => void;
};

const DESCRIPTION_MAX = 1000;

const HEADINGS: Record<ReportSubject, string> = {
  user: 'Report this person',
  listing: 'Report this listing',
  message: 'Report this message',
  chat: 'Report this chat',
};

export default function ReportModal({
  reportedUserId,
  reportedListingId,
  subject = 'user',
  reportedMessage,
  isOpen,
  onClose,
}: ReportModalProps) {
  const reasons = REPORT_REASONS[subject];
  const [category, setCategory] = useState<ReportCategory>(reasons[0]);
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState<{ file: File; preview: string }[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Escape closes, and the page behind doesn't scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const releasePreviews = () => evidence.forEach((e) => URL.revokeObjectURL(e.preview));

  const close = () => {
    releasePreviews();
    onClose();
    // Reset for the next time it opens
    setSuccess(false);
    setError(null);
    setDescription('');
    setEvidence([]);
    setCategory(reasons[0]);
  };

  const addEvidence = (files: FileList | null) => {
    if (!files) return;
    setError(null);
    const room = MAX_REPORT_EVIDENCE - evidence.length;
    const next: { file: File; preview: string }[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) {
        setError('Only photos can be attached.');
        continue;
      }
      if (file.size > PHOTO_PICK_MAX_MB * 1024 * 1024) {
        setError(`A photo was over ${PHOTO_PICK_MAX_MB} MB, so it was left out.`);
        continue;
      }
      if (next.length >= room) {
        setError(`You can attach up to ${MAX_REPORT_EVIDENCE} photos.`);
        break;
      }
      next.push({ file, preview: URL.createObjectURL(file) });
    }
    if (next.length > 0) setEvidence((prev) => [...prev, ...next]);
  };

  const removeEvidence = (index: number) => {
    setEvidence((prev) => {
      URL.revokeObjectURL(prev[index].preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError('Tell us briefly what happened.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    const uploaded: string[] = [];

    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Log in to send a report.');
      if (user.id === reportedUserId) throw new Error("You can't report yourself.");

      for (const item of evidence) {
        uploaded.push(await uploadReportEvidence(supabase, user.id, item.file));
      }

      const { error: dbError } = await supabase.from('reports').insert({
        reporter_id: user.id,
        reported_user_id: reportedUserId,
        reported_listing_id: reportedListingId || null,
        reported_message_id: subject === 'message' ? reportedMessage?.id ?? null : null,
        from_chat: subject === 'chat',
        category,
        description: description.trim(),
        evidence_paths: uploaded,
      });

      if (dbError) throw dbError;
      setSuccess(true);
    } catch (err) {
      // Don't leave screenshots behind for a report that was not filed
      void discardReportEvidence(createClient(), uploaded);
      setError(errorMessage(err, "Couldn't send the report. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <div className="absolute inset-0 bg-slate-900/50 dark:bg-black/70" onClick={() => !isSubmitting && close()} aria-hidden="true" />
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl">
        {success ? (
          <div className="text-center py-4">
            <h3 id="report-title" className="text-lg font-semibold text-slate-900 dark:text-white mb-2">Report sent</h3>
            <p className="text-slate-600 dark:text-slate-400 mb-1">An admin will look at it soon.</p>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">
              You can follow it under{' '}
              <Link href="/reports" className="text-brand-600 dark:text-brand-400 underline" onClick={close}>My reports</Link>.
            </p>
            <p className="text-xs text-slate-500 mb-6">False reports can lead to warnings on your own account.</p>
            <button type="button" onClick={close} className="btn-secondary w-full">Close</button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-5">
              <h3 id="report-title" className="text-lg font-semibold text-slate-900 dark:text-white">{HEADINGS[subject]}</h3>
              <button type="button" onClick={close} className="rounded p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white" aria-label="Close">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            {subject === 'message' && reportedMessage && (
              <blockquote className="mb-4 rounded-md border-l-4 border-red-500/60 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-700 dark:text-slate-300">
                {reportedMessage.hasPhoto && <span className="mr-1">📷</span>}
                <span className="whitespace-pre-wrap break-words">
                  {isPhotoOnlyText(reportedMessage.text) ? 'A photo' : reportedMessage.text}
                </span>
              </blockquote>
            )}
            {(subject === 'message' || subject === 'chat') && (
              <p className="mb-4 text-xs text-slate-500">
                When you send this, a copy of this {subject === 'message' ? 'message and the ones around it' : 'chat'} goes to our moderators so they can review it. Nobody else sees it.
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <fieldset disabled={isSubmitting} className="space-y-4">
                <div className="space-y-2">
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-200">What&apos;s wrong?</span>
                  <div className="grid grid-cols-2 gap-2">
                    {reasons.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        aria-pressed={category === cat}
                        className={`rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                          category === cat
                            ? 'border-red-500/60 bg-red-500/10 text-slate-900 dark:text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="report-details" className="text-sm font-medium text-slate-800 dark:text-slate-200">Details</label>
                  <textarea
                    id="report-details"
                    value={description}
                    maxLength={DESCRIPTION_MAX}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What happened, and when?"
                    className="input-field h-28 resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Screenshots <span className="font-normal text-slate-500">(optional, up to {MAX_REPORT_EVIDENCE})</span>
                  </span>
                  {evidence.length > 0 && (
                    <ul className="flex gap-2">
                      {evidence.map((item, index) => (
                        <li key={item.preview} className="relative h-16 w-16 overflow-hidden rounded-md border border-slate-300 dark:border-slate-700">
                          {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
                          <img src={item.preview} alt={`Screenshot ${index + 1}`} className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeEvidence(index)}
                            className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white hover:bg-red-600"
                            aria-label={`Remove screenshot ${index + 1}`}
                          >
                            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {evidence.length < MAX_REPORT_EVIDENCE && (
                    <>
                      <input
                        ref={fileInput}
                        type="file"
                        accept="image/*"
                        multiple
                        className="sr-only"
                        onChange={(e) => {
                          addEvidence(e.target.files);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        className="btn-secondary text-sm"
                      >
                        Add a screenshot
                      </button>
                    </>
                  )}
                  <p className="text-xs text-slate-500">Only you and our moderators can see these.</p>
                </div>
              </fieldset>

              {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={close} className="btn-ghost flex-1" disabled={isSubmitting}>
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="btn-danger flex-1">
                  {isSubmitting ? 'Sending...' : 'Send report'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
