-- Photos in chat: private bucket, who may upload, send and see them.
-- Run with: supabase test db
BEGIN;
-- Test helpers (repeated in each file, since every file runs on its own and is rolled back)
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
CREATE SCHEMA IF NOT EXISTS tests;

-- Runs a statement as a signed-in user (role authenticated + their JWT), then
-- switches back. Returns 'ok', or the error message if it failed.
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

-- Same, but returns the first column of the first row as text
CREATE OR REPLACE FUNCTION tests.value_as(uid uuid, q text)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
    result text;
BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    EXECUTE q INTO result;
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', '', true);
    RETURN result;
EXCEPTION WHEN OTHERS THEN
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', '', true);
    RETURN 'ERROR: ' || SQLERRM;
END;
$$;

-- Users: b seller, c buyer who writes first, e a stranger
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    ('00000000-0000-0000-0000-00000000000b', 'seller@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000c', 'buyer@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000e', 'stranger@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb);

SELECT plan(17);

-- Newer Supabase storage blocks plain DELETEs on storage.objects (the app must use the
-- Storage API). These tests check the delete policies, so let the DELETE reach them.
-- Only for this test transaction, which is rolled back.
SELECT set_config('storage.allow_delete_query', 'true', true);

INSERT INTO public.listings (id, seller_id, title, category, asking_price, product_age)
VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'Desk lamp', 'Appliances', 100, '1-2 years');

-- The bucket
SELECT results_eq($$SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'chat-photos'$$,
    $$VALUES (false, 5242880::bigint, ARRAY['image/jpeg', 'image/png', 'image/webp']::text[])$$, 'chat-photos is private, 5 MB, and images only');

-- Uploading: only into your own folder
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('chat-photos', '00000000-0000-0000-0000-00000000000c/10000000-0000-0000-0000-000000000001/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp', '00000000-0000-0000-0000-00000000000c')$$),
    'ok', 'a buyer can upload into their own folder');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('chat-photos', '00000000-0000-0000-0000-00000000000b/10000000-0000-0000-0000-000000000001/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.webp', '00000000-0000-0000-0000-00000000000c')$$),
    'row-level security', 'nobody can upload into someone else''s folder');

-- Sending a photo
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$INSERT INTO chat_messages (listing_id, sender_id, recipient_id, message_text, photo_path) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', '📷 Photo', '00000000-0000-0000-0000-00000000000c/10000000-0000-0000-0000-000000000001/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp')$$),
    'ok', 'a photo message can be sent');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$INSERT INTO chat_messages (listing_id, sender_id, recipient_id, message_text, photo_path) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', '📷 Photo', '00000000-0000-0000-0000-00000000000c/10000000-0000-0000-0000-000000000001/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp')$$),
    'already sent', 'the same photo cannot be sent twice');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$INSERT INTO chat_messages (listing_id, sender_id, recipient_id, message_text, photo_path) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', '📷 Photo', '00000000-0000-0000-0000-00000000000c/10000000-0000-0000-0000-000000000001/cccccccc-cccc-cccc-cccc-cccccccccccc.webp')$$),
    'did not finish uploading', 'a photo that was never uploaded is refused');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$INSERT INTO chat_messages (listing_id, sender_id, recipient_id, message_text, photo_path) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', '📷 Photo', '00000000-0000-0000-0000-00000000000b/10000000-0000-0000-0000-000000000001/dddddddd-dddd-dddd-dddd-dddddddddddd.webp')$$),
    'doesn''t belong', 'a photo from someone else''s folder is refused');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$INSERT INTO chat_messages (listing_id, sender_id, recipient_id, message_text, photo_path) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', '📷 Photo', '../../etc/passwd')$$),
    'doesn''t belong', 'a made-up path is refused');

-- Who can see the file
SELECT is((SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'chat-photos'), 1, 'one file exists');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000c', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'chat-photos'$$),
    '1', 'the sender can see their photo');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000b', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'chat-photos'$$),
    '1', 'the person it was sent to can see it');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000e', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'chat-photos'$$),
    '0', 'a stranger cannot see it');

-- Supabase refuses direct DELETEs on storage.objects unless the Storage API sets this switch.
-- The app deletes through the API, so set it here to test the delete rules themselves.
DO $$ BEGIN PERFORM set_config('storage.allow_delete_query', 'true', true); END $$;
-- Taking files out: only an unsent one of your own
INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('chat-photos', '00000000-0000-0000-0000-00000000000c/10000000-0000-0000-0000-000000000001/eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee.webp', '00000000-0000-0000-0000-00000000000c');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000c', $$WITH d AS (DELETE FROM storage.objects WHERE name LIKE '%eeeeeeee-eeee%' RETURNING 1) SELECT count(*) FROM d$$),
    '1', 'an unsent upload can be deleted by its owner');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000c', $$WITH d AS (DELETE FROM storage.objects WHERE name LIKE '%aaaaaaaa-aaaa%' RETURNING 1) SELECT count(*) FROM d$$),
    '0', 'a photo that was sent cannot be deleted');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000e', $$WITH d AS (DELETE FROM storage.objects WHERE name LIKE '%aaaaaaaa-aaaa%' RETURNING 1) SELECT count(*) FROM d$$),
    '0', 'a stranger cannot delete it either');

-- Text-only messages are unchanged
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000c',
    $$INSERT INTO chat_messages (listing_id, sender_id, recipient_id, message_text) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', 'Is it still available?')$$),
    'ok', 'text messages still work');
SELECT ok(NOT has_function_privilege('authenticated', 'public.check_chat_photo()', 'EXECUTE'), 'the photo check is not callable through the API');

SELECT * FROM finish();
ROLLBACK;
