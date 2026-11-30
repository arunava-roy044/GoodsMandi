-- Better reports: message reports, snapshots, evidence photos, who can see what.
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

-- Users: a admin, b the person reporting (a buyer), c the person reported (the seller), e a stranger
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    ('00000000-0000-0000-0000-00000000000a', 'admin@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000b', 'buyer@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000c', 'seller@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000e', 'stranger@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb);
UPDATE public.profiles SET is_admin = true WHERE id = '00000000-0000-0000-0000-00000000000a';

SELECT plan(33);

-- Newer Supabase storage blocks plain DELETEs on storage.objects (the app must use the
-- Storage API). These tests check the delete policies, so let the DELETE reach them.
-- Only for this test transaction, which is rolled back.
SELECT set_config('storage.allow_delete_query', 'true', true);

INSERT INTO public.listings (id, seller_id, title, category, asking_price, product_age)
VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'Desk lamp', 'Appliances', 100, '1-2 years');
-- A chat: c writes, b answers, c writes twice more (inserted directly, no rules involved)
INSERT INTO public.chat_messages (id, listing_id, sender_id, recipient_id, message_text, created_at) VALUES
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', 'Hi, it is available', now() - interval '40 minutes'),
    ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'Great, can I see it?', now() - interval '30 minutes'),
    ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', 'Send an advance on UPI first', now() - interval '20 minutes'),
    ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', 'hello??', now() - interval '10 minutes');

-- Reporting one message
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, reported_message_id, category, description) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 'Scam', 'Asked for money first')$$), 'ok', 'a message sent to me can be reported');
SELECT is((SELECT jsonb_array_length(chat_context) FROM reports WHERE reported_message_id = '20000000-0000-0000-0000-000000000003'), 4, 'the report keeps the messages around it');
SELECT is((SELECT chat_context -> 2 ->> 'reported' FROM reports WHERE reported_message_id = '20000000-0000-0000-0000-000000000003'), 'true', 'the reported message is marked in the snapshot');
SELECT is((SELECT chat_context -> 0 ->> 'from' FROM reports WHERE reported_message_id = '20000000-0000-0000-0000-000000000003'), 'reported', 'the snapshot says who wrote each message');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, reported_message_id, category, description) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 'Scam', 'Again')$$), 'already reported this message', 'the same message cannot be reported twice');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, reported_message_id, category, description) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', 'Harassment', 'Keeps pestering')$$), 'ok', 'a different message can be reported');
SELECT isnt(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, reported_message_id, category, description) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Harassment', 'Own message')$$), 'ok', 'you cannot report yourself');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, reported_message_id, category, description) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Harassment', 'Not sent to me')$$), 'sent to you', 'a message you sent yourself cannot be reported');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000e', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, reported_message_id, category, description) VALUES ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 'Scam', 'Not my chat')$$), 'sent to you', 'a stranger cannot report a message from someone else''s chat');

-- Reporting a whole chat
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, category, description, from_chat) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000001', 'Harassment', 'The whole chat is uncomfortable', true)$$), 'ok', 'a whole chat can be reported');
SELECT is((SELECT jsonb_array_length(chat_context) FROM reports WHERE from_chat AND reported_message_id IS NULL), 4, 'a chat report keeps the recent messages');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, category, description, from_chat) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000001', 'Harassment', 'Again', true)$$), 'already reported this', 'the same chat cannot be reported twice while waiting');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, category, description, from_chat) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'Harassment', 'No listing', true)$$), 'Open the chat', 'a chat report needs the item it is about');

-- New reasons
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, reported_message_id, category, description) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', NULL, NULL, 'Spam', 'Sends the same offer to everyone')$$), 'ok', 'the new Spam reason works');

-- Evidence photos
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000e', $$INSERT INTO reports (reporter_id, reported_user_id, category, description, evidence_paths) VALUES ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000c', 'Scam', 'Screenshot attached', ARRAY['00000000-0000-0000-0000-00000000000e/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp'])$$), 'did not finish uploading', 'a screenshot that was never uploaded is refused');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000e', $$INSERT INTO reports (reporter_id, reported_user_id, category, description, evidence_paths) VALUES ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000c', 'Scam', 'Screenshot attached', ARRAY['00000000-0000-0000-0000-00000000000b/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp'])$$), 'doesn''t belong to you', 'someone else''s file cannot be attached');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000e', $$INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('report-evidence', '00000000-0000-0000-0000-00000000000e/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp', '00000000-0000-0000-0000-00000000000e')$$), 'ok', 'a reporter can upload a screenshot to their own folder');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000e', $$INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('report-evidence', '00000000-0000-0000-0000-00000000000b/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.webp', '00000000-0000-0000-0000-00000000000e')$$), 'row-level security', 'nobody can upload into someone else''s folder');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000e', $$INSERT INTO reports (reporter_id, reported_user_id, category, description, evidence_paths) VALUES ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000c', 'Scam', 'Screenshot attached', ARRAY['00000000-0000-0000-0000-00000000000e/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp'])$$), 'ok', 'a report with a screenshot is accepted');
SELECT throws_ok($$INSERT INTO reports (reporter_id, reported_user_id, category, description, evidence_paths) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'Scam', 'Too many', ARRAY['x1','x2','x3','x4'])$$, '23514', NULL, 'at most 3 screenshots per report');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000e', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'report-evidence'$$), '1', 'the reporter can open their screenshot');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000a', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'report-evidence'$$), '1', 'an admin can open it');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000b', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'report-evidence'$$), '0', 'other students cannot');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000c', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'report-evidence'$$), '0', 'the person reported cannot');
-- Supabase refuses direct DELETEs on storage.objects unless the Storage API sets this switch.
-- The app deletes through the API, so set it here to test the delete rules themselves.
DO $$ BEGIN PERFORM set_config('storage.allow_delete_query', 'true', true); END $$;
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000e', $$WITH d AS (DELETE FROM storage.objects WHERE bucket_id = 'report-evidence' RETURNING 1) SELECT count(*) FROM d$$), '0', 'a screenshot that is part of a report cannot be deleted');

-- Moderators see chat photos only when they are in a reported chat
INSERT INTO storage.objects (bucket_id, name, owner) VALUES
    ('chat-photos', '00000000-0000-0000-0000-00000000000c/10000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.webp', '00000000-0000-0000-0000-00000000000c'),
    ('chat-photos', '00000000-0000-0000-0000-00000000000c/10000000-0000-0000-0000-000000000001/22222222-2222-2222-2222-222222222222.webp', '00000000-0000-0000-0000-00000000000c');
INSERT INTO public.chat_messages (id, listing_id, sender_id, recipient_id, message_text, photo_path, created_at)
VALUES ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b', '📷 Photo', '00000000-0000-0000-0000-00000000000c/10000000-0000-0000-0000-000000000001/11111111-1111-1111-1111-111111111111.webp', now() - interval '5 minutes');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000a', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'chat-photos'$$), '0', 'an admin cannot open chat photos nobody reported');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$INSERT INTO reports (reporter_id, reported_user_id, reported_listing_id, reported_message_id, category, description) VALUES ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', 'Inappropriate photo', 'Rude picture')$$), 'ok', 'a photo message can be reported');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000a', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'chat-photos'$$), '1', 'an admin can open the reported photo, and only that one');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000e', $$SELECT count(*) FROM storage.objects WHERE bucket_id = 'chat-photos'$$), '0', 'a stranger still cannot open chat photos');

-- Who can read reports
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000b', $$SELECT count(*) FROM reports$$), '5', 'a reporter sees their own reports');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000c', $$SELECT count(*) FROM reports$$), '0', 'the person reported sees none');
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000a', $$SELECT count(*) FROM reports$$), '6', 'an admin sees all reports');
SELECT ok(NOT has_function_privilege('authenticated', 'public.snapshot_report_chat()', 'EXECUTE'), 'the snapshot function is not callable through the API');

SELECT * FROM finish();
ROLLBACK;
