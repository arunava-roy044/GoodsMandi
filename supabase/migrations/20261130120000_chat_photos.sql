-- Photos in chat.
--
-- Files live in a PRIVATE bucket (chat-photos), unlike listing photos which are public.
-- A photo is readable only by the person who sent it and the person it was sent to, through
-- short-lived signed links made by the app.
--
-- File name: <sender id>/<listing id>/<random id>.<webp|jpg|png>
-- A message points at its file with chat_messages.photo_path. Photo-only messages carry the
-- text "📷 Photo" so the chat list preview and the existing text rules keep working.

------------------------------------------------------------------------------
-- 1. The private bucket
------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('chat-photos', 'chat-photos', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

------------------------------------------------------------------------------
-- 2. The message column
------------------------------------------------------------------------------
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS photo_path text;
ALTER TABLE public.chat_messages DROP CONSTRAINT IF EXISTS chat_messages_photo_path_length;
ALTER TABLE public.chat_messages
    ADD CONSTRAINT chat_messages_photo_path_length CHECK (photo_path IS NULL OR char_length(photo_path) <= 200);
CREATE INDEX IF NOT EXISTS idx_chat_messages_photo_path
    ON public.chat_messages (photo_path) WHERE photo_path IS NOT NULL;

-- A photo must be the sender's own, for this listing, uploaded, and used only once
CREATE OR REPLACE FUNCTION public.check_chat_photo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.photo_path IS NULL THEN
        RETURN NEW;
    END IF;
    -- Trusted code (dashboard, service role) is not limited
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;

    IF NEW.photo_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|jpeg|png)$'
       OR split_part(NEW.photo_path, '/', 1) <> NEW.sender_id::text
       OR split_part(NEW.photo_path, '/', 2) <> NEW.listing_id::text THEN
        RAISE EXCEPTION 'That photo doesn''t belong to this chat.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'chat-photos' AND name = NEW.photo_path) THEN
        RAISE EXCEPTION 'The photo did not finish uploading. Please try again.';
    END IF;
    IF EXISTS (SELECT 1 FROM chat_messages WHERE photo_path = NEW.photo_path) THEN
        RAISE EXCEPTION 'That photo was already sent.';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_chat_photo() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_check_chat_photo ON public.chat_messages;
CREATE TRIGGER trg_check_chat_photo
    BEFORE INSERT ON public.chat_messages
    FOR EACH ROW EXECUTE PROCEDURE public.check_chat_photo();

------------------------------------------------------------------------------
-- 3. Who may put files in, see them, and take them out
------------------------------------------------------------------------------
-- Upload: only into your own folder, and not while restricted
DROP POLICY IF EXISTS "chat_photos_insert" ON storage.objects;
CREATE POLICY "chat_photos_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'chat-photos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND NOT public.is_banned((SELECT auth.uid()))
);

-- Read: the sender, and the person a message with this photo was sent to
DROP POLICY IF EXISTS "chat_photos_select" ON storage.objects;
CREATE POLICY "chat_photos_select" ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'chat-photos'
    AND (
        (storage.foldername(name))[1] = (SELECT auth.uid())::text
        OR EXISTS (
            SELECT 1 FROM public.chat_messages m
            WHERE m.photo_path = name AND m.recipient_id = (SELECT auth.uid())
        )
    )
);

-- Delete: only your own file that never became a message (cleanup after a failed send)
DROP POLICY IF EXISTS "chat_photos_delete" ON storage.objects;
CREATE POLICY "chat_photos_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'chat-photos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND NOT EXISTS (SELECT 1 FROM public.chat_messages m WHERE m.photo_path = name)
);
