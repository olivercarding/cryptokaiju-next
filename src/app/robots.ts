// src/app/robots.ts
import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // /api/ipfs/ stays open: it serves the artwork on token pages and in
        // share previews. Pages kept out of search results say so themselves
        // (noindex), which a crawler can only see if it may fetch them.
        disallow: ['/api/orders/', '/api/opensea/', '/api/health/', '/api/admin/'],
      },
    ],
    sitemap: 'https://cryptokaiju.io/sitemap.xml',
    host: 'https://cryptokaiju.io',
  }
}
