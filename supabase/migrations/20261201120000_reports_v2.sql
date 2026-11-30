-- Better reports.
--
--  * Report ONE chat message, or a whole chat. The database saves a snapshot of the reported
--    message and the messages around it at the moment of the report, so moderators only ever see
--    chat content somebody actually reported (as the Privacy Notice promises), and the evidence
--    stays even if an account is later deleted.
--  * Up to 3 evidence photos per report, in a private bucket.
--  * More reasons, and the same message (or item) can't be reported twice while a report waits.
--  * Reporters can read their own reports (policy already existed) to see what happened.

------------------------------------------------------------------------------
-- 1. More reasons
------------------------------------------------------------------------------
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'Spam';
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'Threats';
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'Inappropriate photo';
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'Misleading listing';
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'Other';

------------------------------------------------------------------------------
-- 2. New columns
------------------------------------------------------------------------------
ALTER TABLE public.reports
    ADD COLUMN IF NOT EXISTS reported_message_id uuid REFERENCES public.chat_messages(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS from_chat boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS evidence_paths text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS chat_context jsonb;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_evidence_max;
ALTER TABLE public.reports ADD CONSTRAINT reports_evidence_max CHECK (cardinality(evidence_paths) <= 3);
CREATE INDEX IF NOT EXISTS idx_reports_reported_message
    ON public.reports (reported_message_id) WHERE reported_message_id IS NOT NULL;

------------------------------------------------------------------------------
-- 3. The snapshot of the reported chat
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.snapshot_report_chat()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    m chat_messages;
    chat_listing uuid;
BEGIN
    IF NEW.reported_message_id IS NULL AND NOT NEW.from_chat THEN
        RETURN NEW;
    END IF;

    IF NEW.reported_message_id IS NOT NULL THEN
        SELECT * INTO m FROM chat_messages WHERE id = NEW.reported_message_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'That message no longer exists.';
        END IF;
        -- You can report what the other person sent to you, nothing else
        IF m.sender_id <> NEW.reported_user_id OR m.recipient_id IS DISTINCT FROM NEW.reporter_id THEN
            RAISE EXCEPTION 'You can only report messages that were sent to you.';
        END IF;
        chat_listing := m.listing_id;
        NEW.reported_listing_id := m.listing_id;
    ELSE
        chat_listing := NEW.reported_listing_id;
        IF chat_listing IS NULL THEN
            RAISE EXCEPTION 'Open the chat from the item to report it.';
        END IF;
    END IF;

    -- A message report keeps 11 messages before it, itself, and 3 after. A chat report keeps the last 15.
    WITH conv AS (
        SELECT c.*, row_number() OVER (ORDER BY c.created_at, c.id) AS rn
        FROM chat_messages c
        WHERE c.listing_id = chat_listing
          AND ((c.sender_id = NEW.reporter_id AND c.recipient_id = NEW.reported_user_id)
            OR (c.sender_id = NEW.reported_user_id AND c.recipient_id = NEW.reporter_id))
    ),
    pos AS (
        SELECT max(rn) AS last_rn, max(rn) FILTER (WHERE id = NEW.reported_message_id) AS target_rn FROM conv
    )
    SELECT coalesce(jsonb_agg(
               jsonb_build_object(
                   'from', CASE WHEN conv.sender_id = NEW.reporter_id THEN 'reporter' ELSE 'reported' END,
                   'text', conv.message_text,
                   'photo', conv.photo_path,
                   'at', conv.created_at,
                   'reported', conv.id = NEW.reported_message_id
               ) ORDER BY conv.rn), '[]'::jsonb)
    INTO NEW.chat_context
    FROM conv, pos
    WHERE CASE WHEN pos.target_rn IS NULL THEN conv.rn > pos.last_rn - 15
               ELSE conv.rn BETWEEN pos.target_rn - 11 AND pos.target_rn + 3 END;

    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.snapshot_report_chat() FROM PUBLIC, anon, authenticated;

-- Named so it runs after trg_limit_reports (alphabetical order)
DROP TRIGGER IF EXISTS trg_report_snapshot ON public.reports;
CREATE TRIGGER trg_report_snapshot
    BEFORE INSERT ON public.reports
    FOR EACH ROW EXECUTE PROCEDURE public.snapshot_report_chat();

------------------------------------------------------------------------------
-- 4. Checks on a new report (replaces the version from 20261113120000)
------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_reports()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    p text;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;
    IF NEW.reported_listing_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM listings l
        WHERE l.id = NEW.reported_listing_id
          AND (
              l.seller_id = NEW.reported_user_id
              OR EXISTS (
                  SELECT 1 FROM bids b
                  WHERE b.listing_id = l.id AND b.bidder_id = NEW.reported_user_id
              )
              -- reported from a chat about this listing
              OR EXISTS (
                  SELECT 1 FROM chat_messages m
                  WHERE m.listing_id = l.id
                    AND ((m.sender_id = NEW.reported_user_id AND m.recipient_id = NEW.reporter_id)
                      OR (m.sender_id = NEW.reporter_id AND m.recipient_id = NEW.reported_user_id))
              )
          )
    ) THEN
        RAISE EXCEPTION 'That listing has nothing to do with the person you''re reporting.';
    END IF;

    -- The same thing can't be reported twice while the first report is waiting
    IF NEW.reported_message_id IS NOT NULL THEN
        IF EXISTS (SELECT 1 FROM reports
                   WHERE reporter_id = NEW.reporter_id AND reported_message_id = NEW.reported_message_id
                     AND status = 'pending') THEN
            RAISE EXCEPTION 'You already reported this message. Our team will review it.';
        END IF;
    ELSIF EXISTS (
        SELECT 1 FROM reports
        WHERE reporter_id = NEW.reporter_id
          AND reported_user_id = NEW.reported_user_id
          AND reported_listing_id IS NOT DISTINCT FROM NEW.reported_listing_id
          AND reported_message_id IS NULL
          AND from_chat = NEW.from_chat
          AND status = 'pending'
    ) THEN
        RAISE EXCEPTION 'You already reported this. Our team will review it.';
    END IF;

    -- Evidence photos must be the reporter's own, already uploaded
    FOREACH p IN ARRAY NEW.evidence_paths LOOP
        IF p !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|jpeg|png)$'
           OR split_part(p, '/', 1) <> NEW.reporter_id::text THEN
            RAISE EXCEPTION 'One of the photos doesn''t belong to you.';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'report-evidence' AND name = p) THEN
            RAISE EXCEPTION 'A photo did not finish uploading. Please try again.';
        END IF;
    END LOOP;

    IF (SELECT count(*) FROM reports
        WHERE reporter_id = NEW.reporter_id AND created_at > now() - interval '1 day') >= 10 THEN
        RAISE EXCEPTION 'You can send at most 10 reports a day.';
    END IF;
    RETURN NEW;
END;
$$;

------------------------------------------------------------------------------
-- 5. The evidence bucket (private) and who may open what
------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('report-evidence', 'report-evidence', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "report_evidence_insert" ON storage.objects;
CREATE POLICY "report_evidence_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'report-evidence'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND NOT public.is_banned((SELECT auth.uid()))
);

-- The reporter and admins (never the person reported)
DROP POLICY IF EXISTS "report_evidence_select" ON storage.objects;
CREATE POLICY "report_evidence_select" ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'report-evidence'
    AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR (SELECT public.is_admin()))
);

-- Only an upload that never became part of a report (cleanup after a failed send)
DROP POLICY IF EXISTS "report_evidence_delete" ON storage.objects;
CREATE POLICY "report_evidence_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'report-evidence'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND NOT EXISTS (SELECT 1 FROM public.reports r WHERE name = ANY (r.evidence_paths))
);

-- Admins may open a chat photo only if it appears in a reported chat's snapshot
DROP POLICY IF EXISTS "chat_photos_select_reported" ON storage.objects;
CREATE POLICY "chat_photos_select_reported" ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'chat-photos'
    AND (SELECT public.is_admin())
    AND EXISTS (
        SELECT 1 FROM public.reports r
        WHERE r.chat_context @> jsonb_build_array(jsonb_build_object('photo', name))
    )
);
