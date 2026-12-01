-- Deleting a chat message: only the sender can, and it clears the text and photo for both people.
-- Run with: supabase test db
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
CREATE SCHEMA IF NOT EXISTS tests;

-- Runs a statement as a signed-in user, then switches back. Returns 'ok', or the error message.
CREATE OR REPLACE FUNCTION tests.run_as(uid uuid, q text)
RETURNS text
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    EXECUTE q;
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', '', true);
    RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', '', true);
    RETURN SQLERRM;
END;
$$;

-- Users: b seller, c buyer
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    ('00000000-0000-0000-0000-00000000000b', 'seller@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000c', 'buyer@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb);

SELECT plan(6);

INSERT INTO public.listings (id, seller_id, title, category, asking_price, product_age)
VALUES ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'Desk lamp', 'Appliances', 500, '1-2 years');

INSERT INTO public.chat_messages (id, listing_id, sender_id, recipient_id, message_text) VALUES
    ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
     '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', 'Call me on my number');

SELECT isnt(tests.run_as('00000000-0000-0000-0000-00000000000b',
    $$SELECT public.delete_chat_message('31000000-0000-0000-0000-000000000001')$$),
    'ok', 'the person who received a message cannot delete it');

SELECT is((SELECT message_text FROM public.chat_messages WHERE id = '31000000-0000-0000-0000-000000000001'),
    'Call me on my number', 'so the message is unchanged');

SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$SELECT public.delete_chat_message('31000000-0000-0000-0000-000000000001')$$),
    'ok', 'the sender can delete their message');

SELECT is((SELECT message_text FROM public.chat_messages WHERE id = '31000000-0000-0000-0000-000000000001'),
    'This message was deleted', 'its text is replaced');

SELECT isnt((SELECT deleted_at FROM public.chat_messages WHERE id = '31000000-0000-0000-0000-000000000001'),
    NULL, 'and it is marked as deleted');

SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$SELECT public.delete_chat_message('31000000-0000-0000-0000-000000000001')$$),
    'ok', 'deleting it again does nothing and does not fail');

SELECT * FROM finish();
ROLLBACK;
