import Link from 'next/link';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import ListingCard from '@/components/listings/ListingCard';
import CategoryIcon from '@/components/listings/CategoryIcon';
import { createClient } from '@/lib/supabase/server';
import { GUIDES } from '@/lib/guides';
import { CATEGORY_OTHER, LISTING_CATEGORIES } from '@/lib/constants';

export const dynamic = 'force-dynamic';

const SUPABASE_TIMEOUT_MS = 4000;
const FEED_SIZE = 4;

// Never let a slow or paused Supabase hang the landing page: give up and render the logged-out view.
function withTimeout<T>(promise: PromiseLike<T>): Promise<T | null> {
  return Promise.race([
    Promise.resolve(promise).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), SUPABASE_TIMEOUT_MS)),
  ]);
}

async function getHomeData() {
  const supabase = await createClient();
  const userResult = await withTimeout(supabase.auth.getUser());
  const user = userResult?.data.user ?? null;
  const categoryCounts: Record<string, number> = {};
  if (!user) return { user: null, recent: [], activeCount: null, categoryCounts };

  // Listings are only readable when signed in (RLS), so only fetch them for logged-in visitors.
  const [listingsResult, countResult, categoryResult] = await Promise.all([
    withTimeout(
      supabase
        .from('listings')
        .select('id, title, description, asking_price, category, product_age, photos, created_at, seller:profiles!seller_id(id, name, profile_photo_url, rating_avg)')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(FEED_SIZE)
    ),
    withTimeout(
      supabase.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'active')
    ),
    withTimeout(supabase.rpc('listing_category_counts')),
  ]);

  const recent = (listingsResult?.data ?? []).map((listing) => ({
    ...listing,
    // Supabase types the joined seller as an array; it is a single row here.
    seller: Array.isArray(listing.seller) ? listing.seller[0] : listing.seller,
  }));

  for (const row of (categoryResult?.data as { category: string; listings: number }[] | null) ?? []) {
    categoryCounts[row.category] = Number(row.listings);
  }

  return { user, recent, activeCount: countResult?.count ?? null, categoryCounts };
}

const STEPS = [
  {
    title: 'List it in a minute',
    body: 'Snap a few photos, set your price and post. Only students from your college can see it.',
    path: 'M3 9a2 2 0 012-2h.93a2 2 0 001.66-.9l.82-1.2A2 2 0 0110.07 4h3.86a2 2 0 011.66.9l.82 1.2a2 2 0 001.66.9H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9zM15 13a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    title: 'Get offers',
    body: 'Buyers make offers and chat with you. Pick the one you like, and keep a backup buyer.',
    path: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.42-4.03 8-9 8a9.86 9.86 0 01-4.26-.95L3 20l1.4-3.72C3.51 15.04 3 13.57 3 12c0-4.42 4.03-8 9-8s9 3.58 9 8z',
  },
  {
    title: 'Meet on campus',
    body: 'Meet in a public spot, check the item, then pay in person. No shipping, no advance payments.',
    path: 'M17.66 16.66L13.41 20.9a2 2 0 01-2.83 0l-4.24-4.24a8 8 0 1111.32 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z',
  },
];

const PERKS = [
  {
    text: 'Only verified college students',
    path: 'M9 12l2 2 4-4m5.62-4.02A11.96 11.96 0 0112 2.94a11.96 11.96 0 01-8.62 3.04A12 12 0 003 9c0 5.6 3.82 10.3 9 11.62 5.18-1.33 9-6.03 9-11.62 0-1.04-.13-2.05-.38-3.02z',
  },
  {
    text: 'Make offers, get a fair price',
    path: 'M7 7h.01M7 3h5a2 2 0 011.41.59l7 7a2 2 0 010 2.82l-7 7a2 2 0 01-2.82 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z',
  },
  {
    text: 'Meet up and pay in person',
    path: 'M17 20h5v-2a3 3 0 00-5.36-1.86M17 20H7m10 0v-2c0-.66-.13-1.28-.36-1.86M7 20H2v-2a3 3 0 015.36-1.86M7 20v-2c0-.66.13-1.28.36-1.86m0 0a5 5 0 019.28 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  },
];

export default async function HomePage() {
  const { user, recent, activeCount, categoryCounts } = await getHomeData();
  const sellHref = user ? '/listings/create' : '/login?next=/listings/create';

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-emerald-600 to-teal-500 dark:from-brand-900 dark:via-emerald-950 dark:to-teal-950 dark:ring-1 dark:ring-brand-500/20 px-6 py-12 sm:px-12 sm:py-16 text-white shadow-lg shadow-brand-900/10">
            <div
              className="absolute inset-0 opacity-20"
              style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.8) 1px, transparent 1px)', backgroundSize: '22px 22px' }}
              aria-hidden="true"
            />
            <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/15 blur-3xl" aria-hidden="true" />
            <div className="absolute -bottom-32 -left-16 h-72 w-72 rounded-full bg-teal-300/20 blur-3xl" aria-hidden="true" />

            <div className="relative grid grid-cols-1 gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-center">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium ring-1 ring-white/25">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-200" aria-hidden="true" />
                  The student marketplace
                </span>
                <h1 className="mt-4 text-4xl md:text-5xl font-bold tracking-tight">Buy and sell on campus.</h1>
                <p className="mt-4 max-w-xl text-lg text-emerald-50/90">
                  Books, gadgets, cycles and room stuff from people you can meet on campus.
                </p>

                {user ? (
                  <>
                    <form
                      action="/listings"
                      method="get"
                      role="search"
                      className="mt-7 flex max-w-xl gap-2 rounded-xl bg-white p-1.5 shadow-lg dark:bg-slate-900"
                    >
                      <label htmlFor="home-search" className="sr-only">Search listings</label>
                      <input
                        id="home-search"
                        name="q"
                        type="search"
                        placeholder="Search listings"
                        className="min-w-0 flex-1 rounded-lg bg-transparent px-3 py-2 text-slate-900 placeholder-slate-400 outline-none dark:text-white dark:placeholder-slate-500"
                      />
                      <button type="submit" className="btn-primary px-4 py-2 text-sm">
                        Search
                      </button>
                    </form>
                    <div className="mt-4 flex flex-wrap gap-3 text-sm">
                      <Link href="/listings" className="font-medium text-white underline-offset-4 hover:underline">
                        Browse everything &rarr;
                      </Link>
                      <span className="text-white/40" aria-hidden="true">|</span>
                      <Link href={sellHref} className="font-medium text-white underline-offset-4 hover:underline">
                        Sell an item &rarr;
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mt-7 flex flex-col sm:flex-row gap-3">
                      <Link
                        href="/signup"
                        className="rounded-md bg-white px-6 py-2.5 text-center font-semibold text-brand-700 shadow-sm transition-colors hover:bg-emerald-50"
                      >
                        Sign up free
                      </Link>
                      <Link
                        href="/login"
                        className="rounded-md px-6 py-2.5 text-center font-medium text-white ring-1 ring-white/50 transition-colors hover:bg-white/10"
                      >
                        Log in
                      </Link>
                    </div>
                    <p className="mt-4 text-sm text-emerald-50/80">Sign up with your college email to browse and post listings.</p>
                  </>
                )}
              </div>

              <div className="rounded-2xl bg-white/10 p-6 ring-1 ring-white/20 backdrop-blur-sm">
                {activeCount !== null && (
                  <div className="mb-5 border-b border-white/15 pb-5">
                    <div className="text-4xl font-bold">{activeCount}</div>
                    <div className="text-sm text-emerald-50/80">{activeCount === 1 ? 'item' : 'items'} for sale right now</div>
                  </div>
                )}
                <ul className="space-y-4">
                  {PERKS.map((perk) => (
                    <li key={perk.text} className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15" aria-hidden="true">
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={perk.path} />
                        </svg>
                      </span>
                      <span className="text-sm font-medium">{perk.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Rules */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6" aria-label="Community rules">
          <div
            role="note"
            className="flex items-start gap-3 rounded-lg border border-red-200 dark:border-red-500/25 bg-red-50 dark:bg-red-500/[0.07] px-4 py-3 text-sm"
          >
            <svg className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
            </svg>
            <p className="text-red-800 dark:text-red-200/90">
              <span className="font-semibold text-red-900 dark:text-red-100">Play fair. </span>
              Listing illegal items or spamming during bidding can get your account banned.{' '}
              <Link href="/terms" className="font-medium underline underline-offset-2 hover:text-red-950 dark:hover:text-white">
                Read the rules
              </Link>
            </p>
          </div>
        </section>

        {/* How it works */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16" aria-labelledby="how-heading">
          <h2 id="how-heading" className="text-center text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            How it works
          </h2>
          <p className="mt-2 text-center text-slate-600 dark:text-slate-400">Three steps from clutter to cash.</p>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm dark:shadow-none"
              >
                <span className="absolute right-5 top-3 text-6xl font-bold text-slate-100 dark:text-slate-800" aria-hidden="true">
                  {i + 1}
                </span>
                <span
                  className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                  aria-hidden="true"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={step.path} />
                  </svg>
                </span>
                <h3 className="relative mt-4 font-semibold text-slate-900 dark:text-white">{step.title}</h3>
                <p className="relative mt-1 text-sm text-slate-600 dark:text-slate-400">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Categories */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16" aria-labelledby="categories-heading">
          <h2 id="categories-heading" className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Shop by category
          </h2>
          <ul className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[...LISTING_CATEGORIES, CATEGORY_OTHER].map((category) => {
              const count = categoryCounts[category] ?? 0;
              return (
                <li key={category} className="last:odd:col-span-2 lg:last:odd:col-span-1">
                  <Link
                    href={`/listings?category=${encodeURIComponent(category)}`}
                    className="flex h-full items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-4 shadow-sm dark:shadow-none transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md dark:hover:border-brand-500/40"
                  >
                    <CategoryIcon category={category} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{category}</span>
                      {user && (
                        <span className="block text-xs text-slate-500">
                          {count} {count === 1 ? 'item' : 'items'}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Newest listings */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16" aria-labelledby="feed-heading">
          <div className="mb-5">
            <h2 id="feed-heading" className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Just listed
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {user ? 'The newest items from students on campus' : 'Log in to see what students are selling right now'}
            </p>
          </div>

          {recent.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {recent.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} />
                ))}
              </div>
              <div className="mt-8 flex justify-center">
                <Link href="/listings" className="btn-primary inline-flex items-center gap-2 px-6">
                  {activeCount !== null ? `Browse all ${activeCount} items` : 'Browse all items'}
                  <span aria-hidden="true">&rarr;</span>
                </Link>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 px-6 py-12 text-center">
              {user ? (
                <>
                  <p className="text-base font-medium text-slate-900 dark:text-white">No items for sale yet</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Be the first to list something for other students.</p>
                  <Link href="/listings/create" className="btn-primary inline-block mt-5">
                    Sell an item
                  </Link>
                </>
              ) : (
                <>
                  <p className="text-base font-medium text-slate-900 dark:text-white">Listings are visible to signed-in students</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Log in or sign up with your college email to see what&apos;s for sale.
                  </p>
                  <Link href="/login" className="btn-primary inline-block mt-5">
                    Log in
                  </Link>
                </>
              )}
            </div>
          )}
        </section>

        {/* Guides */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-24" aria-labelledby="guides-heading">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="guides-heading" className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Student guides
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Buy better, sell faster and stay safe</p>
            </div>
            <Link href="/guides" className="text-sm font-medium text-brand-700 dark:text-brand-300 hover:underline underline-offset-4">
              All guides &rarr;
            </Link>
          </div>
          <ul className="grid gap-4 md:grid-cols-3">
            {GUIDES.slice(0, 3).map((guide) => (
              <li key={guide.slug}>
                <Link
                  href={`/guides/${guide.slug}`}
                  className="block h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm dark:shadow-none transition-colors hover:border-brand-300 dark:hover:border-brand-500/40"
                >
                  <h3 className="font-semibold text-slate-900 dark:text-white">{guide.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{guide.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <Footer />
    </div>
  );
}
