'use client';

// What a moderator sees under a report: the saved copy of the reported chat (taken when the
// report was sent, so it is still there if the chat changes or an account is deleted) and any
// screenshots the reporter attached. Photos open through short-lived links; the database only
// lets admins open chat photos that appear in a reported chat.

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { CHAT_PHOTO_BUCKET, isPhotoOnlyText } from '@/lib/chatPhotos';
import { REPORT_EVIDENCE_BUCKET, signedEvidenceUrls } from '@/lib/reportEvidence';

export type ReportChatMessage = {
  from: 'reporter' | 'reported';
  text: string;
  photo: string | null;
  at: string;
  reported: boolean;
};

type Props = {
  chatContext: ReportChatMessage[] | null;
  evidencePaths: string[];
  reporterName: string;
  reportedName: string;
};

function Photo({ url, label }: { url?: string; label: string }) {
  if (!url) return <span className="text-xs text-slate-500">{label} unavailable</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block">
      {/* eslint-disable-next-line @next/next/no-img-element -- private signed link */}
      <img src={url} alt={label} className="max-h-40 w-auto rounded-md border border-slate-300 dark:border-slate-700 object-cover" loading="lazy" />
    </a>
  );
}

export default function ReportEvidence({ chatContext, evidencePaths, reporterName, reportedName }: Props) {
  const [chatUrls, setChatUrls] = useState<Record<string, string>>({});
  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});

  const chatPhotoPaths = useMemo(
    () => (chatContext ?? []).map((m) => m.photo).filter((p): p is string => !!p),
    [chatContext]
  );

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    (async () => {
      const [chat, evidence] = await Promise.all([
        signedEvidenceUrls(supabase, CHAT_PHOTO_BUCKET, chatPhotoPaths),
        signedEvidenceUrls(supabase, REPORT_EVIDENCE_BUCKET, evidencePaths),
      ]);
      if (!cancelled) {
        setChatUrls(chat);
        setEvidenceUrls(evidence);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chatPhotoPaths, evidencePaths]);

  if ((!chatContext || chatContext.length === 0) && evidencePaths.length === 0) return null;

  return (
    <div className="space-y-3">
      {evidencePaths.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Screenshots from {reporterName}</p>
          <div className="flex flex-wrap gap-2">
            {evidencePaths.map((path, i) => (
              <Photo key={path} url={evidenceUrls[path]} label={`Screenshot ${i + 1}`} />
            ))}
          </div>
        </div>
      )}

      {chatContext && chatContext.length > 0 && (
        <details className="rounded-lg border border-slate-200 dark:border-slate-700/50 bg-white/60 dark:bg-slate-900/40" open={chatContext.some((m) => m.reported)}>
          <summary className="cursor-pointer select-none px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">
            Saved chat ({chatContext.length} messages)
          </summary>
          <ul className="space-y-2 px-4 pb-4 pt-1">
            {chatContext.map((m, i) => (
              <li
                key={`${m.at}-${i}`}
                className={`rounded-md px-3 py-2 text-sm ${
                  m.reported
                    ? 'border border-red-500/50 bg-red-500/10'
                    : 'border border-slate-200 dark:border-slate-700/50 bg-slate-50 dark:bg-slate-900/50'
                }`}
              >
                <div className="mb-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {m.from === 'reported' ? reportedName : reporterName}
                  </span>
                  <span>{m.from === 'reported' ? 'reported person' : 'reporter'}</span>
                  <span>{new Date(m.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                  {m.reported && <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-semibold text-red-700 dark:text-red-300">Reported message</span>}
                </div>
                {m.photo && <Photo url={chatUrls[m.photo]} label="Chat photo" />}
                {!(m.photo && isPhotoOnlyText(m.text)) && (
                  <p className="whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">{m.text}</p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
