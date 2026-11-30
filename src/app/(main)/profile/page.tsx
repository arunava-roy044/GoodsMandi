import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { formatPrice, timeAgo } from '@/lib/utils';
import ProfileHeader from '@/components/profile/ProfileHeader';

export const metadata = { title: 'Your profile | GoodsMandi' };

const PROFILE_COLUMNS =
  'id, name, year_of_study, branch_course, profile_photo_url, verified, rating_avg, total_items_sold, warning_count';

type OfferRow = {
  id: string;
  listing_id: string;
  bid_amount: number;
  status: 'pending' | 'selected' | 'backup' | 'rejected';
  created_at: string;
  listing: { title: string; status: string; photos: string[] | null } | null;
};

// Small square photo for list rows, with a tag icon when there is no photo
function Thumb({ src }: { src: string | null | undefined }) {
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 7h.01M7 3h5a2 2 0 011.41.59l7 7a2 2 0 010 2.82l-7 7a2 2 0 01-2.82 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z" />
        </svg>
      )}
    </span>
  );
}

function SectionTitle({ icon, chip, children }: { icon: React.ReactNode; chip: string; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-lg font-semibold text-slate-900 dark:text-white">
      <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${chip}`} aria-hidden="true">{icon}</span>
      {children}
    </h2>
  );
}

const OFFER_BADGES: Record<OfferRow['status'], { label: string; className: string }> = {
  pending: { label: 'Waiting', className: 'badge-warning' },
  selected: { label: 'Accepted', className: 'badge-success' },
  backup: { label: 'Backup buyer', className: 'badge-info' },
  rejected: { label: 'Not accepted', className: 'badge-neutral' },
};

export default async function OwnProfilePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/profile');
  }

  // Independent queries, so run them together
  const [profileRes, listingsRes, offersRes] = await Promise.all([
    supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', user.id).maybeSingle(),
    supabase
      .from('listings')
      .select('id, title, asking_price, photos, created_at', { count: 'exact' })
      .eq('seller_id', user.id)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(3),
    supabase
      .from('bids')
      .select('id, listing_id, bid_amount, status, created_at, listing:listings(title, status, photos)')
      .eq('bidder_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  const profile = profileRes.data;
  if (!profile) {
    return (
      <div className="max-w-xl mx-auto glass-card px-6 py-12 text-center">
        <h1 className="text-lg font-medium text-slate-900 dark:text-white mb-2">We couldn&apos;t load your profile</h1>
        <p className="text-slate-600 dark:text-slate-400 mb-5">
          {profileRes.error ? 'Something went wrong on our side. Refresh to try again.' : 'Your profile hasn’t been set up yet. Add your details in Settings.'}
        </p>
        <Link href="/profile/settings" className="btn-primary">Open settings</Link>
      </div>
    );
  }

  const activeListings = listingsRes.data ?? [];
  const activeCount = listingsRes.count ?? activeListings.length;
  const offers = (offersRes.data as unknown as OfferRow[] | null) ?? [];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <ProfileHeader profile={profile} activeListingCount={activeCount} email={user.email} isOwn />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Listings */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <SectionTitle
              chip="bg-brand-100 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"
              icon={<svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5a2 2 0 011.41.59l7 7a2 2 0 010 2.82l-7 7a2 2 0 01-2.82 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z" /></svg>}
            >
              Your listings
            </SectionTitle>
            <Link href="/listings/my" className="text-sm text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300">
              Manage all &rarr;
            </Link>
          </div>

          {activeListings.length > 0 ? (
            <ul className="glass-card divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
              {activeListings.map((listing) => (
                <li key={listing.id}>
                  <Link href={`/listings/${listing.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <Thumb src={listing.photos?.[0]} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-slate-900 dark:text-slate-100">{listing.title}</div>
                      <div className="text-xs text-slate-500">Listed {timeAgo(listing.created_at)}</div>
                    </div>
                    <div className="shrink-0 font-medium text-brand-600 dark:text-brand-400">{formatPrice(listing.asking_price)}</div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="glass-card border-dashed px-4 py-10 text-center">
              <p className="font-medium text-slate-900 dark:text-white">Nothing for sale right now</p>
              <p className="mt-1 mb-4 text-sm text-slate-600 dark:text-slate-400">Turn the things you don&apos;t use into cash.</p>
              <Link href="/listings/create" className="btn-primary">Sell an item</Link>
            </div>
          )}
          {activeCount > activeListings.length && (
            <p className="text-xs text-slate-500">Showing your {activeListings.length} newest of {activeCount}.</p>
          )}
        </section>

        {/* Offers */}
        <section className="space-y-3">
          <SectionTitle
            chip="bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400"
            icon={<svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
          >
            Your offers
          </SectionTitle>

          {offers.length > 0 ? (
            <ul className="glass-card divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
              {offers.map((offer) => {
                const badge = OFFER_BADGES[offer.status] ?? OFFER_BADGES.pending;
                const content = (
                  <>
                    <Thumb src={offer.listing?.photos?.[0]} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-slate-900 dark:text-slate-100">{offer.listing?.title ?? 'Listing no longer available'}</div>
                      <div className="text-xs text-slate-500">
                        You offered {formatPrice(offer.bid_amount)} · {timeAgo(offer.created_at)}
                      </div>
                    </div>
                    <span className={`${badge.className} shrink-0`}>{badge.label}</span>
                  </>
                );
                return (
                  <li key={offer.id}>
                    {offer.listing ? (
                      <Link href={`/listings/${offer.listing_id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        {content}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 px-4 py-3">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="glass-card border-dashed px-4 py-10 text-center">
              <p className="font-medium text-slate-900 dark:text-white">No offers yet</p>
              <p className="mt-1 mb-4 text-sm text-slate-600 dark:text-slate-400">Find something you like and make an offer.</p>
              <Link href="/listings" className="btn-secondary">Browse listings</Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
