// Icon and colour for each listing category, used on the home page tiles.
// Class strings are written out in full so Tailwind keeps them.

const STYLES: Record<string, { chip: string; path: string }> = {
  'Books & Study Material': {
    chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    path: 'M12 6.25v13m0-13C10.8 5.5 9.2 5 7.5 5S4.2 5.5 3 6.25v13C4.2 18.5 5.8 18 7.5 18s3.3.5 4.5 1.25m0-13C13.2 5.5 14.8 5 16.5 5s3.3.5 4.5 1.25v13C19.8 18.5 18.2 18 16.5 18s-3.3.5-4.5 1.25',
  },
  'Electronics & Gadgets': {
    chip: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    path: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  },
  'Furniture & Room Essentials': {
    chip: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    path: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  },
  'Cycles & Transport': {
    chip: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    path: 'M2 17.5a3.5 3.5 0 107 0 3.5 3.5 0 10-7 0M15 17.5a3.5 3.5 0 107 0 3.5 3.5 0 10-7 0M5.5 17.5L9 10h6l3.5 7.5M9 10l3 7.5M15 10l-1-3h-2',
  },
  Appliances: {
    chip: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
    path: 'M13 10V3L4 14h7v7l9-11h-7z',
  },
  'Clothing & Misc': {
    chip: 'bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300',
    path: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z',
  },
};

const FALLBACK = {
  chip: 'bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-300',
  path: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
};

export default function CategoryIcon({ category, className = 'h-11 w-11' }: { category: string; className?: string }) {
  const style = STYLES[category] ?? FALLBACK;
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-xl ${style.chip} ${className}`} aria-hidden="true">
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={style.path} />
      </svg>
    </span>
  );
}
