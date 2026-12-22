import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { ToastProvider } from '@/components/ui/Toast'
import { ADSENSE_CLIENT } from '@/lib/adsense'
import { THEME_SCRIPT } from '@/lib/theme'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'GoodsMandi | Buy and sell on campus',
  description: 'A marketplace for college students to buy and sell secondhand books, electronics, cycles and room essentials.',
  // Lets Google AdSense confirm that this site belongs to our AdSense account.
  // The ad code itself loads only on the guides (src/components/ads/AdSenseScript.tsx).
  other: { 'google-adsense-account': ADSENSE_CLIENT },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className={`${inter.className} bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 min-h-screen antialiased`}>
        <ToastProvider>
          <div className="flex flex-col min-h-screen">
            {children}
          </div>
        </ToastProvider>
      </body>
    </html>
  )
}
