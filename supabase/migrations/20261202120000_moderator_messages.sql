-- Let admins send a short message to a student, for example about a report on
-- their listing, without warning or banning them. The message reaches the student
-- as a notification (bell pop-up) and is logged in admin_actions.

ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS message text
    CHECK (message IS NULL OR char_length(message) <= 1000);

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE public.notifications
    ADD CONSTRAINT notifications_kind_check CHECK (kind IN (
        'new_offer', 'offer_changed', 'offer_accepted', 'listing_sold', 'backup_chosen',
        'deal_cancelled', 'listing_relisted', 'new_message', 'report_reviewed',
        'warning_received', 'account_banned', 'account_unbanned', 'listing_removed',
        'listing_expired', 'privacy_request_update', 'listing_restored',
        'buyer_cancelled_relisted', 'buyer_cancelled_promoted',
        'moderator_message'
    ));

CREATE OR REPLACE FUNCTION public.admin_send_message(p_target uuid, p_message text, p_listing uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    admin uuid := auth.uid();
    body text := btrim(coalesce(p_message, ''));
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Only admins can do this.';
    END IF;
    IF body = '' THEN
        RAISE EXCEPTION 'Write a message first.';
    END IF;
    IF char_length(body) > 1000 THEN
        RAISE EXCEPTION 'Keep the message under 1000 characters.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_target) THEN
        RAISE EXCEPTION 'User not found.';
    END IF;
    IF p_listing IS NOT NULL AND NOT EXISTS (SELECT 1 FROM listings WHERE id = p_listing) THEN
        p_listing := NULL;
    END IF;

    INSERT INTO notifications (user_id, kind, listing_id, actor_id, message)
    VALUES (p_target, 'moderator_message', p_listing, NULL, body);

    INSERT INTO admin_actions (admin_id, action, target_user_id, target_listing_id, reason)
    VALUES (admin, 'send_message', p_target, p_listing, left(body, 500));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_send_message(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_send_message(uuid, text, uuid) TO authenticated;
