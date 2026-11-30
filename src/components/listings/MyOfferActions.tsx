'use client';

// What a buyer can do about their own offer, in plain sight (the listing page and the chat):
//  - an offer the seller hasn't answered yet: "Withdraw offer"
//  - an offer the seller accepted (and the sale isn't rated): "Cancel purchase"
// Nothing shows for people with no offer on this listing, or for the seller.

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ui/Toast';
import { Spinner } from '@/components/ui/Spinner';
import { errorMessage, formatPrice } from '@/lib/utils';

type State = {
  bidAmount: number;
  bidStatus: string;
  listingStatus: string;
  iAmSelectedBuyer: boolean;
  iRated: boolean;
};

type Props = {
  listingId: string;
  /** Tighter layout for the strip at the top of a chat */
  compact?: boolean;
};

export default function MyOfferActions({ listingId, compact = false }: Props) {
  const router = useRouter();
  const { showToast } = useToast();
  const [state, setState] = useState<State | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const me = userData.user?.id;
    if (!me) {
      setState(null);
      return;
    }
    const [{ data: bid }, { data: listing }, { count: ratedCount }] = await Promise.all([
      supabase.from('bids').select('bid_amount, status').eq('listing_id', listingId).eq('bidder_id', me).maybeSingle(),
      supabase.from('listings').select('status, selected_bidder_id, seller_id').eq('id', listingId).maybeSingle(),
      supabase.from('ratings').select('id', { head: true, count: 'exact' }).eq('listing_id', listingId).eq('rater_id', me),
    ]);
    if (!bid || !listing || listing.seller_id === me) {
      setState(null);
      return;
    }
    setState({
      bidAmount: Number(bid.bid_amount),
      bidStatus: String(bid.status),
      listingStatus: String(listing.status),
      iAmSelectedBuyer: listing.selected_bidder_id === me,
      iRated: (ratedCount ?? 0) > 0,
    });
  }, [listingId]);

  useEffect(() => {
    // Loads once the page is shown; the setState calls happen after the data arrives
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!state) return null;

  const canWithdraw = state.listingStatus === 'active' && state.bidStatus === 'pending';
  const canCancel = state.listingStatus === 'sold' && state.iAmSelectedBuyer && !state.iRated;
  if (!canWithdraw && !canCancel) return null;

  const run = async (fn: 'withdraw_offer' | 'cancel_purchase', done: string) => {
    setBusy(true);
    try {
      const { error } = await createClient().rpc(fn, { p_listing: listingId });
      if (error) throw error;
      showToast(done, 'success');
      setConfirming(false);
      await load();
      router.refresh();
    } catch (err) {
      showToast(errorMessage(err, 'That did not work. Please try again.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const box = compact
    ? 'border-b border-slate-200 dark:border-slate-800 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 sm:px-4'
    : 'rounded-md border border-amber-500/30 bg-amber-500/10 p-3';

  return (
    <div className={box}>
      {!confirming ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-slate-800 dark:text-slate-200">
            {canWithdraw
              ? <>Your offer of <span className="font-semibold">{formatPrice(state.bidAmount)}</span> is waiting for the seller.</>
              : <>The seller accepted your offer of <span className="font-semibold">{formatPrice(state.bidAmount)}</span>.</>}
          </span>
          <button
            type="button"
            onClick={() => (canWithdraw ? void run('withdraw_offer', 'Offer withdrawn') : setConfirming(true))}
            disabled={busy}
            className="rounded-md border border-slate-300 dark:border-slate-600 px-3 py-1 text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-60"
          >
            {busy ? <Spinner size="sm" /> : canWithdraw ? 'Withdraw offer' : 'Cancel purchase'}
          </button>
        </div>
      ) : (
        <div className="space-y-2 text-sm" role="alertdialog" aria-label="Cancel this purchase?">
          <p className="font-medium text-slate-900 dark:text-white">Cancel this purchase?</p>
          <ul className="list-disc space-y-0.5 pl-5 text-slate-700 dark:text-slate-300">
            <li>The seller is told, and the item goes to the next buyer or back up for sale.</li>
            <li>You can&apos;t make an offer on this item again.</li>
            <li>Cancelling 3 purchases within 30 days stops you making new offers for a while.</li>
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => void run('cancel_purchase', 'Purchase cancelled')}
              disabled={busy}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
            >
              {busy ? <Spinner size="sm" /> : 'Yes, cancel purchase'}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="btn-secondary text-sm">
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
