import type { Metadata } from 'next';
import Link from 'next/link';
import { GUIDES, readingMinutes } from '@/lib/guides';

export const metadata: Metadata = {
  title: 'Student guides to buying and selling second-hand | GoodsMandi',
  description: 'Practical guides for students on buying used cycles, phones and laptops, pricing textbooks, writing listings and meeting safely.',
};

export default function GuidesPage() {
  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">Student guides</h1>
      <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
        Practical advice on buying and selling second-hand in college. You don&apos;t need an account to read them.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {GUIDES.map((guide) => (
          <li key={guide.slug}>
            <Link
              href={`/guides/${guide.slug}`}
              className="flex h-full flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm dark:shadow-none transition-colors hover:border-brand-300 dark:hover:border-brand-500/40"
            >
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{guide.title}</h2>
              <p className="mt-2 flex-1 text-sm text-slate-600 dark:text-slate-400">{guide.description}</p>
              <p className="mt-4 text-xs text-slate-500">{readingMinutes(guide)} min read</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
