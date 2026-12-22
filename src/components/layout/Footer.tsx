import Link from 'next/link'

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 mt-auto">
      <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between">
        <div className="flex flex-col items-center md:items-start mb-4 md:mb-0">
          <span className="text-base font-semibold text-slate-900 dark:text-white">GoodsMandi</span>
          <p className="text-sm text-slate-500 mt-1">Buy and sell within your college community.</p>
        </div>
        
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
          <Link href="/about" className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
            About
          </Link>
          <Link href="/guides" className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
            Guides
          </Link>
          <Link href="/terms" className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
            Terms of Service
          </Link>
          <Link href="/privacy" className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
            Privacy Notice
          </Link>
          <span className="text-slate-600 dark:text-slate-400">
            &copy; {new Date().getFullYear()} GoodsMandi
          </span>
        </div>
      </div>
    </footer>
  )
}
