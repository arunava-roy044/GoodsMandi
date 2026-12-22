import { ADSENSE_CLIENT } from '@/lib/adsense';
import UnloadAdsOnLeave from './UnloadAdsOnLeave';

// Loads Google's ad code. Use it only on pages with real content to read. AdSense does not
// allow ads on login, chat, admin, navigation or empty pages, and rejected the site for
// that in December 2026, so do not move this back to the root layout.
//
// It is a plain tag, not next/script, so that it is in the HTML that Google's checker reads.
export default function AdSenseScript() {
  return (
    <>
      <script
        async
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
        crossOrigin="anonymous"
      />
      <UnloadAdsOnLeave />
    </>
  );
}
