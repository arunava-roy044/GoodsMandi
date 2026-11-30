import Link from 'next/link';

type Profile = {
  name: string | null;
  year_of_study: number | null;
  branch_course: string | null;
  profile_photo_url: string | null;
  verified: boolean | null;
  rating_avg: number | string | null;
  total_items_sold: number | null;
  warning_count: number | null;
};

interface ProfileHeaderProps {
  profile: Profile;
  activeListingCount: number;
  /** Only shown on your own profile */
  email?: string;
  /** Your own profile shows the warning count and quick actions; others only see a clean record badge */
  isOwn?: boolean;
}

const STAR_PATH =
  'M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z';

function StatTile({
  label,
  icon,
  chip,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  chip: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 px-3 py-3 sm:px-4">
      <span className={`hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${chip}`} aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1 text-center sm:text-left">
        <dt className="text-xs text-slate-600 dark:text-slate-400">{label}</dt>
        <dd className="text-xl font-semibold text-slate-900 dark:text-white">{children}</dd>
      </div>
    </div>
  );
}

export default function ProfileHeader({ profile, activeListingCount, email, isOwn = false }: ProfileHeaderProps) {
  const name = profile.name?.trim() || 'Student';
  // NUMERIC columns can arrive as strings; normalise before formatting
  const rating = Number(profile.rating_avg ?? 0);
  const warnings = profile.warning_count ?? 0;

  return (
    <section className="glass-card overflow-hidden">
      {/* Cover band */}
      <div className="relative h-28 sm:h-36 bg-gradient-to-br from-brand-500 via-emerald-500 to-teal-400 dark:from-brand-800 dark:via-emerald-900 dark:to-teal-900">
        <div
          className="absolute inset-0 opacity-25 dark:opacity-20"
          style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
          aria-hidden="true"
        />
        <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/15 blur-2xl" aria-hidden="true" />
      </div>

      <div className="relative px-5 pb-6 sm:px-8 sm:pb-8">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start sm:gap-6">
          <div className="-mt-14 sm:-mt-16 h-28 w-28 sm:h-32 sm:w-32 shrink-0 overflow-hidden rounded-full ring-4 ring-white dark:ring-slate-900 shadow-lg bg-gradient-to-br from-brand-100 to-emerald-200 dark:from-brand-900 dark:to-emerald-950 flex items-center justify-center">
            {profile.profile_photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.profile_photo_url} alt={name} className="h-full w-full object-cover" />
            ) : (
              <span className="text-5xl font-semibold text-brand-700 dark:text-brand-300">{name.charAt(0).toUpperCase()}</span>
            )}
          </div>

          <div className="min-w-0 flex-1 text-center sm:pt-4 sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{name}</h1>
              {profile.verified && (
                <span className="badge-success gap-1">
                  <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                  Verified student
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              {profile.year_of_study ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5zm0 0v6m-6.16-9.42A12 12 0 0012 20a12 12 0 006.16-9.42" /></svg>
                  Year {profile.year_of_study}
                </span>
              ) : null}
              {profile.branch_course?.trim() ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.25v13m0-13C10.8 5.5 9.2 5 7.5 5S4.2 5.5 3 6.25v13C4.2 18.5 5.8 18 7.5 18s3.3.5 4.5 1.25m0-13C13.2 5.5 14.8 5 16.5 5s3.3.5 4.5 1.25v13C19.8 18.5 18.2 18 16.5 18s-3.3.5-4.5 1.25" /></svg>
                  {profile.branch_course.trim()}
                </span>
              ) : null}
            </div>
            {email && <p className="mt-2 truncate text-sm text-slate-500">{email}</p>}
          </div>

          {isOwn && (
            <div className="flex shrink-0 gap-2 sm:pt-4">
              <Link href="/profile/settings" className="btn-secondary px-4 py-2 text-sm">
                Edit profile
              </Link>
              <Link href="/listings/create" className="btn-primary px-4 py-2 text-sm">
                Sell an item
              </Link>
            </div>
          )}
        </div>

        <dl className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          <StatTile
            label="Rating"
            chip="bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"
            icon={<svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20"><path d={STAR_PATH} /></svg>}
          >
            {rating > 0 ? (
              <span className="inline-flex items-center gap-1">
                <svg className="h-4 w-4 text-amber-500 dark:text-amber-400 sm:hidden" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true"><path d={STAR_PATH} /></svg>
                {rating.toFixed(1)}
              </span>
            ) : (
              <span className="text-sm font-normal text-slate-500 dark:text-slate-400">None yet</span>
            )}
          </StatTile>
          <StatTile
            label="Items sold"
            chip="bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400"
            icon={<svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>}
          >
            {profile.total_items_sold ?? 0}
          </StatTile>
          <StatTile
            label="For sale"
            chip="bg-brand-100 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"
            icon={<svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5a2 2 0 011.41.59l7 7a2 2 0 010 2.82l-7 7a2 2 0 01-2.82 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z" /></svg>}
          >
            <span className="text-brand-600 dark:text-brand-400">{activeListingCount}</span>
          </StatTile>
        </dl>

        <div className="mt-4 flex justify-center sm:justify-start">
          {warnings === 0 ? (
            <span className="badge-success gap-1">
              <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
              No reports on record
            </span>
          ) : (
            isOwn && (
              <span className="badge-warning">
                {warnings} of 3 warnings. At 3 your account is restricted.
              </span>
            )
          )}
        </div>
      </div>
    </section>
  );
}
