'use client';

import { useEffect } from 'react';

// Links inside the site don't reload the page, so ad code loaded by a guide would stay
// active on the next page, such as login or chat. Reload once when leaving the guides,
// which gives that page a clean start without the ad code.
export default function UnloadAdsOnLeave() {
  useEffect(() => {
    return () => {
      if (!/^\/guides\/[^/]+/.test(window.location.pathname)) window.location.reload();
    };
  }, []);

  return null;
}
