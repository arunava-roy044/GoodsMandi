import type { MetadataRoute } from 'next';
import { GUIDES } from '@/lib/guides';

const SITE = 'https://goodsmandi.com';

// Only pages that can be read without logging in
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...['', '/about', '/guides', '/terms', '/privacy'].map((path) => ({ url: `${SITE}${path}` })),
    ...GUIDES.map((guide) => ({ url: `${SITE}/guides/${guide.slug}`, lastModified: guide.updated })),
  ];
}
