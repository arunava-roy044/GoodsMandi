-- Offer revoke: a buyer can back out of an offer the seller already accepted.
--
-- Until now a buyer could only withdraw an offer that was still waiting (withdraw_offer).
-- Once the seller accepted, only the seller could undo it (relist_listing / promote_backup_buyer).
--
-- cancel_purchase(listing):
--   * only the accepted buyer can call it, and only before the sale has been rated
--   * if the seller chose a backup buyer, that person becomes the buyer
--   * otherwise the listing goes back up for sale and the other offers are open again
--   * the seller is told either way, and the cancellation is recorded
--   * someone who cancels 3 purchases within 30 days can't make new offers until the oldest
--     one is 30 days old
-- The buyer who backed out keeps a declined offer on that listing, so they can't offer on the
-- same item again (same as a buyer the seller dropped with relist_listing).

------------------------------------------------------------------------------
-- 1. Record of cancellations (private: only the functions below read or write it)
------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.purchase_cancellations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    listing_id uuid REFERENCES public.listings(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_purchase_cancellations_buyer
    ON public.purchase_cancellations (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_cancellations_listing
    ON public.purchase_cancellations (listing_id);
ALTER TABLE public.purchase_cancellations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.purchase_cancellations FROM PUBLIC, anon, authenticated;

------------------------------------------------------------------------------
-- 2. New notification kinds for the seller
------------------------------------------------------------------------------
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE public.notifications
    ADD CONSTRAINT notifications_kind_check CHECK (kind IN (
        'new_offer', 'offer_changed', 'offer_accepted', 'listing_sold', 'backup_chosen',
        'deal_cancelled', 'listing_relisted', 'new_message', 'report_reviewed',
        'warning_received', 'account_banned', 'account_unbanned', 'listing_removed',
        'listing_expired', 'privacy_request_update', 'listing_restored',
        'buyer_cancelled_relisted', 'buyer_cancelled_promoted'
    ));

------------------------------------------------------------------------------
-- 3. The function
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_purchase(p_listing uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    me uuid := auth.uid();
    l listings;
    backup uuid;
    other uuid;
BEGIN
    IF me IS NULL THEN
        RAISE EXCEPTION 'Log in to cancel a purchase.';
    END IF;

    SELECT * INTO l FROM listings WHERE id = p_listing FOR UPDATE;
    IF NOT FOUND OR l.status <> 'sold' OR l.selected_bidder_id IS DISTINCT FROM me THEN
        RAISE EXCEPTION 'You have no accepted offer on this listing.';
    END IF;
    IF EXISTS (SELECT 1 FROM ratings WHERE listing_id = l.id) THEN
        RAISE EXCEPTION 'This sale has already been rated, so it can''t be cancelled.';
    END IF;

    PERFORM public.enter_trusted_mode();

    INSERT INTO purchase_cancellations (buyer_id, listing_id) VALUES (me, l.id);
    UPDATE bids SET status = 'rejected' WHERE listing_id = l.id AND bidder_id = me;

    backup := l.backup_bidder_id;
    IF backup IS NOT NULL AND NOT public.is_banned(backup) THEN
        UPDATE bids SET status = 'selected' WHERE listing_id = l.id AND bidder_id = backup;
        UPDATE listings SET selected_bidder_id = backup, backup_bidder_id = NULL WHERE id = l.id;
        PERFORM notify(backup, 'offer_accepted', l.id, l.seller_id);
        PERFORM notify(l.seller_id, 'buyer_cancelled_promoted', l.id, me);
        RETURN 'backup_promoted';
    END IF;

    -- No usable backup: the listing goes back up and everyone else's offer is open again
    FOR other IN
        UPDATE bids SET status = 'pending'
        WHERE listing_id = l.id AND bidder_id <> me AND status IN ('rejected', 'backup')
        RETURNING bidder_id
    LOOP
        PERFORM notify(other, 'listing_relisted', l.id, l.seller_id);
    END LOOP;
    UPDATE listings
    SET status = 'active', selected_bidder_id = NULL, backup_bidder_id = NULL,
        removed_reason = NULL, active_since = now()
    WHERE id = l.id;
    PERFORM notify(l.seller_id, 'buyer_cancelled_relisted', l.id, me);
    RETURN 'relisted';
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_purchase(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_purchase(uuid) TO authenticated;

------------------------------------------------------------------------------
-- 4. Too many cancellations: no new offers for a while
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_offers_after_cancellations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    n integer;
    oldest timestamptz;
BEGIN
    -- Trusted code (dashboard, service role, other functions) is not limited
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;
    SELECT count(*), min(created_at) INTO n, oldest
    FROM purchase_cancellations
    WHERE buyer_id = NEW.bidder_id AND created_at > now() - interval '30 days';
    IF n >= 3 THEN
        RAISE EXCEPTION 'You have cancelled % purchases in the last 30 days, so you can''t make new offers right now. You can offer again on %.',
            n, to_char(oldest + interval '30 days', 'DD Mon YYYY');
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.limit_offers_after_cancellations() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_limit_offers_after_cancellations ON public.bids;
CREATE TRIGGER trg_limit_offers_after_cancellations
    BEFORE INSERT ON public.bids
    FOR EACH ROW EXECUTE PROCEDURE public.limit_offers_after_cancellations();
