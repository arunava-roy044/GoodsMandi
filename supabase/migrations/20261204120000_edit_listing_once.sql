-- One edit per listing.
--
-- A seller can change everything about an active listing (title, category, price, age,
-- description, photos) exactly ONCE. Before this, a seller could change details any number of
-- times until the first offer arrived, and then not at all. Now:
--   * the first change to any detail is allowed at any time while the listing is active,
--     even after offers, and is recorded in listings.edited_at;
--   * any further change to those details is refused, whatever the offers;
--   * everyone with a waiting offer is told the listing was edited, and buyers can see it was;
--   * edited_at can't be set or cleared by hand: the database fills it in.
-- Photos: a file is only locked while the listing still shows it and has offers (see
-- listing_photo_locked), so replaced photos can be deleted from storage after the edit.

------------------------------------------------------------------------------
-- 1. The record
------------------------------------------------------------------------------
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS edited_at timestamptz;

------------------------------------------------------------------------------
-- 2. The rule (replaces protect_listing from 20261113120000)
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_listing()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    uid uuid := auth.uid();
    p text;
BEGIN
    IF uid IS NULL THEN
        RETURN NEW;
    END IF;

    -- Photos must be the seller's own uploads
    IF TG_OP = 'INSERT' OR NEW.photos IS DISTINCT FROM OLD.photos THEN
        IF COALESCE(array_length(NEW.photos, 1), 0) > 5 THEN
            RAISE EXCEPTION 'A listing can have at most 5 photos.';
        END IF;
        FOREACH p IN ARRAY COALESCE(NEW.photos, '{}'::text[]) LOOP
            IF NOT public.is_own_storage_url(p, 'listing-photos', NEW.seller_id) THEN
                RAISE EXCEPTION 'Listing photos must be uploaded through GoodsMandi.';
            END IF;
        END LOOP;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status IS DISTINCT FROM 'active'
            OR NEW.selected_bidder_id IS NOT NULL
            OR NEW.backup_bidder_id IS NOT NULL
        THEN
            RAISE EXCEPTION 'New listings must start active, with no buyer chosen.';
        END IF;
        NEW.removed_reason := NULL;
        NEW.active_since := now();
        NEW.edited_at := NULL;
        RETURN NEW;
    END IF;

    -- UPDATE
    IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.seller_id IS DISTINCT FROM OLD.seller_id
        OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION 'Listing ownership cannot be changed.';
    END IF;

    IF NEW.removed_reason IS DISTINCT FROM OLD.removed_reason
        OR NEW.flagged IS DISTINCT FROM OLD.flagged
        OR NEW.active_since IS DISTINCT FROM OLD.active_since
    THEN
        RAISE EXCEPTION 'These listing fields are managed by GoodsMandi.';
    END IF;

    IF NEW.selected_bidder_id IS DISTINCT FROM OLD.selected_bidder_id
        OR NEW.backup_bidder_id IS DISTINCT FROM OLD.backup_bidder_id
    THEN
        RAISE EXCEPTION 'Choose buyers with the Accept and Make backup buttons.';
    END IF;

    -- Nobody sets this by hand: it is filled in below when the one edit is made
    NEW.edited_at := OLD.edited_at;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
        -- The only status change a seller makes directly: taking an active listing down
        IF OLD.status = 'active' AND NEW.status = 'removed' THEN
            IF public.is_banned(uid)
                AND (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status')
            THEN
                RAISE EXCEPTION 'Your account is restricted, so you can only remove your listings.';
            END IF;
            NEW.removed_reason := 'seller';
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'Use the Accept, Relist or Renew buttons to change a listing''s status.';
    END IF;

    -- Any other edit
    IF public.is_banned(uid) THEN
        RAISE EXCEPTION 'Your account is restricted, so you can only remove your listings.';
    END IF;
    IF OLD.status <> 'active' THEN
        RAISE EXCEPTION 'This listing is closed and can''t be changed.';
    END IF;
    IF NEW.title IS DISTINCT FROM OLD.title
        OR NEW.description IS DISTINCT FROM OLD.description
        OR NEW.asking_price IS DISTINCT FROM OLD.asking_price
        OR NEW.category IS DISTINCT FROM OLD.category
        OR NEW.product_age IS DISTINCT FROM OLD.product_age
        OR NEW.photos IS DISTINCT FROM OLD.photos
    THEN
        IF OLD.edited_at IS NOT NULL THEN
            RAISE EXCEPTION 'You have already used the one edit this listing allows.';
        END IF;
        NEW.edited_at := now();
    END IF;

    RETURN NEW;
END;
$$;

------------------------------------------------------------------------------
-- 3. Tell the people with a waiting offer
------------------------------------------------------------------------------
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE public.notifications
    ADD CONSTRAINT notifications_kind_check CHECK (kind IN (
        'new_offer', 'offer_changed', 'offer_accepted', 'listing_sold', 'backup_chosen',
        'deal_cancelled', 'listing_relisted', 'new_message', 'report_reviewed',
        'warning_received', 'account_banned', 'account_unbanned', 'listing_removed',
        'listing_expired', 'privacy_request_update', 'listing_restored',
        'buyer_cancelled_relisted', 'buyer_cancelled_promoted',
        'moderator_message',
        'listing_edited'
    ));

CREATE OR REPLACE FUNCTION public.notify_on_listing_edit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    b uuid;
BEGIN
    FOR b IN SELECT bidder_id FROM bids WHERE listing_id = NEW.id AND status = 'pending' LOOP
        PERFORM notify(b, 'listing_edited', NEW.id, NEW.seller_id);
    END LOOP;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_on_listing_edit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_on_listing_edit ON public.listings;
CREATE TRIGGER trg_notify_on_listing_edit
    AFTER UPDATE ON public.listings
    FOR EACH ROW
    WHEN (OLD.edited_at IS NULL AND NEW.edited_at IS NOT NULL)
    EXECUTE PROCEDURE public.notify_on_listing_edit();
