import type { Metadata } from 'next';
import Link from 'next/link';
import { SUPPORT_EMAIL } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'About GoodsMandi',
  description: 'GoodsMandi is an independent student project for buying and selling second-hand items on campus. Here is how it works and how to reach us.',
};

const LINK = 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300';
const H2 = 'mt-8 mb-3 text-xl font-semibold text-slate-900 dark:text-white';

export default function AboutPage() {
  return (
    <div className="max-w-3xl mx-auto">
      <article className="glass-card p-6 sm:p-10 leading-relaxed text-slate-700 dark:text-slate-300">
        <h1 className="mb-4 text-3xl font-semibold text-slate-900 dark:text-white">About GoodsMandi</h1>
        <p>
          GoodsMandi is a marketplace where college students buy and sell second-hand books, electronics, cycles and
          room essentials with other students on their campus. It is an independent student project. It is not run or
          endorsed by the college.
        </p>

        <h2 className={H2}>Why it exists</h2>
        <p>
          Students need the same things every year, and others are getting rid of them at the same time. GoodsMandi puts
          the two in one place, so useful things get used again and nobody has to scroll through group chats to find them.
        </p>

        <h2 className={H2}>How it works</h2>
        <ul className="ml-5 list-disc space-y-2">
          <li>You sign up with your college email address, which you have to confirm.</li>
          <li>Sellers post an item with photos and an asking price. Only signed-in students can see listings.</li>
          <li>Buyers make a private offer of at least 70% of the asking price, and chat with the seller.</li>
          <li>You meet on campus, check the item, and pay each other directly.</li>
        </ul>
        <p className="mt-4">
          GoodsMandi does not handle payments, deliver items or take a share of the sale. Using it is free. We plan to
          show Google ads on our guides to help cover running costs.
        </p>

        <h2 className={H2}>Keeping it safe</h2>
        <p>
          Students can report a listing, a message or an account, and moderators review the reports. Our{' '}
          <Link href="/terms" className={LINK}>Terms of Service</Link> list what can&apos;t be sold, and our{' '}
          <Link href="/privacy" className={LINK}>Privacy Notice</Link> explains what data we keep. Before your first
          deal, read{' '}
          <Link href="/guides/meeting-safely-and-avoiding-scams" className={LINK}>how to meet safely and avoid scams</Link>.
        </p>

        <h2 className={H2}>Contact us</h2>
        <p>
          For questions, problems or ideas, write to{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={`${LINK} break-all`}>{SUPPORT_EMAIL}</a>.
        </p>
      </article>
    </div>
  );
}
