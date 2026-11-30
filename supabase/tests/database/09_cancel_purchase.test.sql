-- cancel_purchase: a buyer backs out of an accepted offer.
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

-- Users: b seller, c first buyer, d backup buyer, e a stranger
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    ('00000000-0000-0000-0000-00000000000b', 'seller@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000c', 'buyer@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000d', 'buyer2@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb),
    ('00000000-0000-0000-0000-00000000000e', 'stranger@stu.upes.ac.in', '{"adult_confirmed":true,"terms_accepted":true,"privacy_notice_version":"test"}'::jsonb);

SELECT plan(22);

-- Listing 1: c offers and is accepted, d offers and is the backup
INSERT INTO public.listings (id, seller_id, title, category, asking_price, product_age)
VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'Desk lamp', 'Appliances', 100, '1-2 years');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000c', $$INSERT INTO bids (listing_id, bidder_id, bid_amount) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 90)$$), 'ok', 'c makes an offer');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000d', $$INSERT INTO bids (listing_id, bidder_id, bid_amount) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d', 80)$$), 'ok', 'd makes an offer');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$SELECT accept_offer((SELECT id FROM bids WHERE bidder_id = '00000000-0000-0000-0000-00000000000c'))$$), 'ok', 'seller accepts c');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000b', $$SELECT set_backup_buyer((SELECT id FROM bids WHERE bidder_id = '00000000-0000-0000-0000-00000000000d'))$$), 'ok', 'seller picks d as backup');

-- Who may cancel
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000e', $$SELECT cancel_purchase('10000000-0000-0000-0000-000000000001')$$),
    'no accepted offer', 'a stranger cannot cancel someone else''s purchase');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000d', $$SELECT cancel_purchase('10000000-0000-0000-0000-000000000001')$$),
    'no accepted offer', 'the backup buyer cannot cancel before they hold the item');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000b', $$SELECT cancel_purchase('10000000-0000-0000-0000-000000000001')$$),
    'no accepted offer', 'the seller cannot use the buyer''s cancel');

-- c cancels: the backup buyer gets the item
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000c', $$SELECT cancel_purchase('10000000-0000-0000-0000-000000000001')$$),
    'backup_promoted', 'c cancels and the backup buyer takes over');
SELECT results_eq($$SELECT status::text, selected_bidder_id, backup_bidder_id FROM listings WHERE id = '10000000-0000-0000-0000-000000000001'$$,
    $$VALUES ('sold', '00000000-0000-0000-0000-00000000000d'::uuid, NULL::uuid)$$, 'the listing is now sold to the backup buyer');
SELECT results_eq($$SELECT bidder_id, status::text FROM bids WHERE listing_id = '10000000-0000-0000-0000-000000000001' ORDER BY bid_amount DESC$$,
    $$VALUES ('00000000-0000-0000-0000-00000000000c'::uuid, 'rejected'), ('00000000-0000-0000-0000-00000000000d'::uuid, 'selected')$$, 'c is declined and d is selected');
SELECT ok(EXISTS (SELECT 1 FROM notifications WHERE user_id = '00000000-0000-0000-0000-00000000000b' AND kind = 'buyer_cancelled_promoted' AND actor_id = '00000000-0000-0000-0000-00000000000c'), 'the seller is told the buyer cancelled and the backup took over');
SELECT ok(EXISTS (SELECT 1 FROM notifications WHERE user_id = '00000000-0000-0000-0000-00000000000d' AND kind = 'offer_accepted'), 'the backup buyer is told they now have it');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000c', $$SELECT cancel_purchase('10000000-0000-0000-0000-000000000001')$$),
    'no accepted offer', 'c cannot cancel twice');

-- d cancels too: nobody is left, so the listing goes back up
SELECT is(tests.value_as('00000000-0000-0000-0000-00000000000d', $$SELECT cancel_purchase('10000000-0000-0000-0000-000000000001')$$),
    'relisted', 'with no backup the listing is relisted');
SELECT results_eq($$SELECT status::text, selected_bidder_id, backup_bidder_id FROM listings WHERE id = '10000000-0000-0000-0000-000000000001'$$,
    $$VALUES ('active', NULL::uuid, NULL::uuid)$$, 'the listing is active again with no buyer');
SELECT ok(EXISTS (SELECT 1 FROM notifications WHERE user_id = '00000000-0000-0000-0000-00000000000b' AND kind = 'buyer_cancelled_relisted' AND actor_id = '00000000-0000-0000-0000-00000000000d'), 'the seller is told it is back up for sale');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000c', $$INSERT INTO bids (listing_id, bidder_id, bid_amount) VALUES ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 95)$$),
    'duplicate|unique|already', 'a buyer who backed out cannot offer on the same item again');

-- A rated sale is final
INSERT INTO public.listings (id, seller_id, title, category, asking_price, product_age, status, selected_bidder_id)
VALUES ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'Kettle', 'Appliances', 100, '1-2 years', 'sold', '00000000-0000-0000-0000-00000000000e');
INSERT INTO public.ratings (listing_id, rater_id, rated_user_id, rating_value)
VALUES ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000e', 5);
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000e', $$SELECT cancel_purchase('10000000-0000-0000-0000-000000000002')$$),
    'already been rated', 'a rated sale cannot be cancelled');

-- Cancelling too often blocks new offers
INSERT INTO public.listings (id, seller_id, title, category, asking_price, product_age)
VALUES ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', 'Bag', 'Appliances', 100, '1-2 years');
INSERT INTO public.purchase_cancellations (buyer_id, created_at) VALUES
    ('00000000-0000-0000-0000-00000000000e', now() - interval '2 days'),
    ('00000000-0000-0000-0000-00000000000e', now() - interval '5 days');
SELECT is(tests.run_as('00000000-0000-0000-0000-00000000000e', $$INSERT INTO bids (listing_id, bidder_id, bid_amount) VALUES ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000e', 90)$$),
    'ok', 'two recent cancellations still allow a new offer');
DELETE FROM public.bids WHERE bidder_id = '00000000-0000-0000-0000-00000000000e';
INSERT INTO public.purchase_cancellations (buyer_id, created_at) VALUES ('00000000-0000-0000-0000-00000000000e', now() - interval '9 days');
SELECT matches(tests.run_as('00000000-0000-0000-0000-00000000000e', $$INSERT INTO bids (listing_id, bidder_id, bid_amount) VALUES ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000e', 90)$$),
    'cancelled 3 purchases', 'three cancellations in 30 days block new offers');

-- Privileges
SELECT ok(has_function_privilege('authenticated', 'public.cancel_purchase(uuid)', 'EXECUTE') AND NOT has_function_privilege('anon', 'public.cancel_purchase(uuid)', 'EXECUTE'),
    'cancel_purchase is for signed-in users only');
SELECT ok(NOT has_table_privilege('authenticated', 'public.purchase_cancellations', 'SELECT') AND NOT has_table_privilege('anon', 'public.purchase_cancellations', 'SELECT'),
    'the cancellation record is private');

SELECT * FROM finish();
ROLLBACK;
