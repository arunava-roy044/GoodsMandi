import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdSenseScript from '@/components/ads/AdSenseScript';
import { formatGuideDate, getGuide, GUIDES, readingMinutes } from '@/lib/guides';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = getGuide((await params).slug);
  if (!guide) return {};
  return {
    title: `${guide.title} | GoodsMandi`,
    description: guide.description,
    alternates: { canonical: `https://goodsmandi.com/guides/${guide.slug}` },
  };
}

export default async function GuidePage({ params }: Props) {
  const guide = getGuide((await params).slug);
  if (!guide) notFound();

  const index = GUIDES.indexOf(guide);
  const more = [1, 2].map((step) => GUIDES[(index + step) % GUIDES.length]);

  return (
    <div className="max-w-3xl mx-auto">
      <AdSenseScript />
      <Link href="/guides" className="mb-5 inline-block text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
        &larr; All guides
      </Link>

      <article className="glass-card p-6 sm:p-10 break-words">
        <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">{guide.title}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Updated <time dateTime={guide.updated}>{formatGuideDate(guide.updated)}</time> · {readingMinutes(guide)} min read
        </p>

        <div className="mt-6 space-y-4 leading-relaxed text-slate-700 dark:text-slate-300">
          {guide.intro.map((p) => <p key={p}>{p}</p>)}
        </div>

        {guide.sections.map((section) => (
          <section key={section.heading} className="mt-8">
            <h2 className="mb-3 text-xl font-semibold text-slate-900 dark:text-white">{section.heading}</h2>
            <div className="space-y-4 leading-relaxed text-slate-700 dark:text-slate-300">
              {section.paragraphs?.map((p) => <p key={p}>{p}</p>)}
              {section.list && (
                <ul className="ml-5 list-disc space-y-2">
                  {section.list.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
              {section.after && <p>{section.after}</p>}
            </div>
          </section>
        ))}
      </article>

      <nav aria-label="More guides" className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-white">Read next</h2>
        <ul className="space-y-2">
          {more.map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300">
                {g.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
