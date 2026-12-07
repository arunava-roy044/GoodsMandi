import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ListingForm from '@/components/listings/ListingForm';

export const metadata: Metadata = { title: 'Edit listing | GoodsMandi' };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Notice({ title, children, listingId }: { title: string; children: React.ReactNode; listingId: string }) {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="glass-card p-6 text-center">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">{title}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-5">{children}</p>
        <Link href={`/listings/${listingId}`} className="btn-secondary inline-block">Back to the listing</Link>
      </div>
    </div>
  );
}

// A listing can be edited by its seller, once, while it is still for sale. The database enforces
// all of this too; this page just explains it kindly instead of failing on Save.
export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect(`/login?next=/listings/${id}/edit`);

  const { data: listing } = await supabase
    .from('listings')
    .select('id, seller_id, title, description, category, asking_price, product_age, photos, status, edited_at')
    .eq('id', id)
    .maybeSingle();

  // Same answer for "doesn't exist" and "not yours", so nothing is given away
  if (!listing || listing.seller_id !== userData.user.id) notFound();

  if (listing.status !== 'active') {
    return (
      <Notice title="This listing is closed" listingId={id}>
        Only listings that are still for sale can be edited.
      </Notice>
    );
  }
  if (listing.edited_at) {
    return (
      <Notice title="You've already used your one edit" listingId={id}>
        A listing can be edited one time. If something is badly wrong, you can remove this listing and post a new one.
      </Notice>
    );
  }

  const { count } = await supabase
    .from('bids')
    .select('id', { count: 'exact', head: true })
    .eq('listing_id', id)
    .eq('status', 'pending');

  return (
    <ListingForm
      listing={{
        id: listing.id,
        title: listing.title,
        description: listing.description,
        category: listing.category,
        asking_price: listing.asking_price,
        product_age: listing.product_age,
        photos: listing.photos ?? [],
        offers: count ?? 0,
      }}
    />
  );
}
