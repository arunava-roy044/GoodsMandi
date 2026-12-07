-- One edit per listing: price, details and photos can be changed once, even after offers.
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

-- Users: b seller, c and d buyers, e a stranger, g a restricted seller
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    ('00000000-0000-0000-0000-00000000000b', 'seller@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000c', 'buyer@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000d', 'buyer2@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000e', 'stranger@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000f', 'restricted@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb);

SELECT plan(33);

INSERT INTO public.listings (id, seller_id, title, category, asking_price, product_age, description, photos) VALUES
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'Desk lamp', 'Appliances', 100, '1-2 years', 'Works well', ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/old1.webp']),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'Kettle', 'Appliances', 100, '1-2 years', 'Works well', ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/old2.webp']),
    ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000b', 'Lamp5', 'Appliances', 100, '1-2 years', 'Works well', ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/old5.webp']),
    ('10000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-00000000000b', 'Bag', 'Appliances', 100, '1-2 years', 'Works well', ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/old6.webp']),
    ('10000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-00000000000b', 'Fan', 'Appliances', 100, '1-2 years', 'Works well', ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/old7.webp']),
    ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000f', 'Mug', 'Appliances', 100, '1-2 years', 'Works well', ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000f/old4.webp']);
INSERT INTO public.listings (id, seller_id, title, category, asking_price, product_age, status, selected_bidder_id)
VALUES ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', 'Chair', 'Furniture', 100, '1-2 years', 'sold', '00000000-0000-0000-0000-00000000000c');
UPDATE public.profiles SET banned = true WHERE id = '00000000-0000-0000-0000-00000000000f';
SELECT tests.run_as('00000000-0000-0000-0000-00000000000c', $$INSERT INTO bids (listing_id, bidder_id, bid_amount) VALUES ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000c', 90)$$);
SELECT tests.run_as('00000000-0000-0000-0000-00000000000d', $$INSERT INTO bids (listing_id, bidder_id, bid_amount) VALUES ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000d', 80)$$);

SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET asking_price = 120, description = 'Now with a charger', title = 'Desk lamp with charger' WHERE id = '10000000-0000-0000-0000-000000000001'$$), 'ok', 'the first edit is allowed');
SELECT ok((SELECT edited_at IS NOT NULL FROM listings WHERE id = '10000000-0000-0000-0000-000000000001'), 'the listing records that it was edited');
SELECT is((SELECT asking_price::int FROM listings WHERE id = '10000000-0000-0000-0000-000000000001'), 120, 'the new price is saved');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET asking_price = 90 WHERE id = '10000000-0000-0000-0000-000000000001'$$), 'already used the one edit', 'a second edit is refused');
SELECT is((SELECT asking_price::int FROM listings WHERE id = '10000000-0000-0000-0000-000000000001'), 120, 'a refused edit changes nothing');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET edited_at = NULL, asking_price = 80 WHERE id = '10000000-0000-0000-0000-000000000001'$$), 'already used the one edit', 'clearing edited_at does not buy another edit');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET edited_at = NULL WHERE id = '10000000-0000-0000-0000-000000000001'$$), 'ok', 'setting edited_at by hand is ignored, not an error');
SELECT ok((SELECT edited_at IS NOT NULL FROM listings WHERE id = '10000000-0000-0000-0000-000000000001'), 'and it stays recorded');
SELECT is((SELECT count(*)::int FROM notifications WHERE kind = 'listing_edited' AND listing_id = '10000000-0000-0000-0000-000000000001'), 0, 'nobody is notified when there were no offers');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET edited_at = now() WHERE id = '10000000-0000-0000-0000-000000000005'$$), 'ok', 'faking edited_at does not burn the edit');
SELECT is((SELECT edited_at FROM listings WHERE id = '10000000-0000-0000-0000-000000000005') IS NULL, true, 'edited_at is still empty');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET title = 'Lamp5' WHERE id = '10000000-0000-0000-0000-000000000005'$$), 'ok', 'saving the same values is not an edit');
SELECT is((SELECT edited_at FROM listings WHERE id = '10000000-0000-0000-0000-000000000005') IS NULL, true, 'and the edit is still available');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET photos = ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/1.webp','https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/2.webp','https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/3.webp','https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/4.webp','https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/5.webp','https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/6.webp'] WHERE id = '10000000-0000-0000-0000-000000000005'$$), 'at most 5 photos', 'more than 5 photos are refused');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET photos = ARRAY['https://evil.example/x.png'] WHERE id = '10000000-0000-0000-0000-000000000005'$$), 'uploaded through GoodsMandi', 'photos from elsewhere are refused');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET photos = ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000e/x.webp'] WHERE id = '10000000-0000-0000-0000-000000000005'$$), 'uploaded through GoodsMandi', 'someone else''s photos are refused');
SELECT is((SELECT edited_at FROM listings WHERE id = '10000000-0000-0000-0000-000000000005') IS NULL, true, 'refused photo edits did not use up the edit');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET photos = ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/new1.webp','https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/new2.webp'] WHERE id = '10000000-0000-0000-0000-000000000005'$$), 'ok', 'new photos can be saved');
SELECT is((SELECT cardinality(photos) FROM listings WHERE id = '10000000-0000-0000-0000-000000000005'), 2, 'the photo list was replaced');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET photos = ARRAY['https://furntiuxjxzuevrqlpdw.supabase.co/storage/v1/object/public/listing-photos/00000000-0000-0000-0000-00000000000b/new3.webp'] WHERE id = '10000000-0000-0000-0000-000000000005'$$), 'already used the one edit', 'photos count as the one edit');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET asking_price = 150 WHERE id = '10000000-0000-0000-0000-000000000002'$$), 'ok', 'a listing with offers can be edited once');
SELECT is((SELECT count(*)::int FROM notifications WHERE kind = 'listing_edited' AND listing_id = '10000000-0000-0000-0000-000000000002' AND actor_id = '00000000-0000-0000-0000-00000000000b'), 2, 'everyone with a waiting offer is told');
SELECT ok(EXISTS (SELECT 1 FROM notifications WHERE kind = 'listing_edited' AND user_id = '00000000-0000-0000-0000-00000000000c' AND listing_id = '10000000-0000-0000-0000-000000000002'), 'including the first buyer');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET asking_price = 99 WHERE id = '10000000-0000-0000-0000-000000000002'$$), 'already used the one edit', 'and not again');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET asking_price = 10 WHERE id = '10000000-0000-0000-0000-000000000003'$$), 'closed', 'a sold listing cannot be edited');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000f', $$UPDATE listings SET asking_price = 10 WHERE id = '10000000-0000-0000-0000-000000000004'$$), 'restricted', 'a restricted seller cannot edit');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000e', $$UPDATE listings SET asking_price = 1 WHERE id = '10000000-0000-0000-0000-000000000006'$$), 'ok', 'a stranger''s update is accepted but matches no row');
SELECT is((SELECT asking_price::int FROM listings WHERE id = '10000000-0000-0000-0000-000000000006'), 100, 'and changes nothing');
SELECT is((SELECT edited_at FROM listings WHERE id = '10000000-0000-0000-0000-000000000006') IS NULL, true, 'and does not use up the owner''s edit');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET description = 'selling prescription pills' WHERE id = '10000000-0000-0000-0000-000000000007'$$), 'ok', 'an edit that adds a banned word is saved');
SELECT is((SELECT flagged FROM listings WHERE id = '10000000-0000-0000-0000-000000000007'), true, 'and the listing is flagged for review');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$UPDATE listings SET status = 'removed' WHERE id = '10000000-0000-0000-0000-000000000001'$$), 'ok', 'an edited listing can still be taken down');
SELECT ok(NOT has_function_privilege('authenticated', 'public.notify_on_listing_edit()', 'EXECUTE'), 'the notification trigger is not callable through the API');

SELECT * FROM finish();
ROLLBACK;
