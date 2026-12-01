-- Delete a chat message you sent, for both people in the chat.
--
-- The row stays, so the conversation keeps its order and read receipts, but its text
-- becomes "This message was deleted", any photo is unlinked and deleted_at is set.
-- Reports already made about the chat keep their own copy (reports.chat_context).
-- The other person can still report the sender and attach screenshots.

ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE FUNCTION public.delete_chat_message(p_message uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    me uuid := auth.uid();
    m chat_messages;
BEGIN
    IF me IS NULL THEN
        RAISE EXCEPTION 'Please log in again.';
    END IF;

    SELECT * INTO m FROM chat_messages WHERE id = p_message FOR UPDATE;
    IF NOT FOUND OR m.sender_id <> me THEN
        RAISE EXCEPTION 'You can only delete messages you sent.';
    END IF;
    IF m.deleted_at IS NOT NULL THEN
        RETURN;
    END IF;

    UPDATE chat_messages
    SET message_text = 'This message was deleted',
        photo_path = NULL,
        deleted_at = now()
    WHERE id = p_message;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_chat_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_chat_message(uuid) TO authenticated;
