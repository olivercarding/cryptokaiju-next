// src/app/sitemap.ts
import { MetadataRoute } from 'next'
import KaijuBatchService from '@/lib/services/KaijuBatchService'
import { getBlogPosts } from '@/lib/contentful'
import { unstable_cache } from 'next/cache'
import { listKaijuTokenIds } from '@/lib/server/kaijuTokens'
import { blogPostPath } from '@/lib/blogSeo'
import { PRIVACY_POLICY_UPDATED, TERMS_UPDATED } from '@/lib/legal'

// The list is kept for an hour. Only a complete list is stored, and an
// earlier one keeps being used if a refresh fails.
const listTokenIdsCached = unstable_cache(() => listKaijuTokenIds(fetch, 'managed'), ['kaiju-token-ids-v1'], {
  revalidate: 3600,
})

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://cryptokaiju.io'
  
  // Helper to ensure trailing slash
  const withTrailingSlash = (url: string) => url.endsWith('/') ? url : `${url}/`
  
  // Static pages. Pages that ask to stay out of search results (the wallet
  // collection and the shipping form) are not listed. A date is given only
  // where it is known: stamping every page with "now" tells crawlers nothing.
  const staticPages: MetadataRoute.Sitemap = [
    { url: withTrailingSlash(baseUrl), changeFrequency: 'daily', priority: 1 },
    { url: withTrailingSlash(`${baseUrl}/about`), changeFrequency: 'monthly', priority: 0.8 },
    { url: withTrailingSlash(`${baseUrl}/kaijudex`), changeFrequency: 'weekly', priority: 0.9 },
    { url: withTrailingSlash(`${baseUrl}/nft`), changeFrequency: 'monthly', priority: 0.6 },
    { url: withTrailingSlash(`${baseUrl}/faq`), changeFrequency: 'monthly', priority: 0.5 },
    { url: withTrailingSlash(`${baseUrl}/blog`), changeFrequency: 'weekly', priority: 0.7 },
    {
      url: withTrailingSlash(`${baseUrl}/privacy`),
      lastModified: new Date(PRIVACY_POLICY_UPDATED),
      changeFrequency: 'yearly',
      priority: 0.2,
    },
    {
      url: withTrailingSlash(`${baseUrl}/terms`),
      lastModified: new Date(TERMS_UPDATED),
      changeFrequency: 'yearly',
      priority: 0.2,
    },
  ]

  // Batch and blog pages. If Contentful cannot be read this throws, which
  // keeps the previous sitemap (or fails the build) instead of publishing one
  // with those pages missing.
  const batches = await KaijuBatchService.getAllBatches()
  const batchPages: MetadataRoute.Sitemap = batches.map(batch => ({
    url: withTrailingSlash(`${baseUrl}/kaijudex/${batch.slug}`),
    changeFrequency: 'monthly' as const,
    priority: batch.featured ? 0.8 : 0.6,
  }))

  const blogPosts = await getBlogPosts(100)
  const blogPages: MetadataRoute.Sitemap = blogPosts.map(post => ({
    url: withTrailingSlash(`${baseUrl}${blogPostPath(String(post.fields.slug))}`),
    lastModified: new Date(post.sys.updatedAt || post.fields.publishDate),
    changeFrequency: 'monthly' as const,
    priority: post.fields.featured ? 0.7 : 0.5,
  }))

  // Individual Kaiju pages: exactly the tokens that exist on-chain (burned
  // and never-minted IDs are left out). If the chain cannot be read and no
  // earlier list is held, token pages are omitted rather than guessed.
  let kaijuPages: MetadataRoute.Sitemap = []

  try {
    const tokenIds = await listTokenIdsCached()
    kaijuPages = tokenIds.map(tokenId => ({
      url: withTrailingSlash(`${baseUrl}/kaiju/${tokenId}`),
      changeFrequency: 'monthly' as const,
      priority: 0.4,
    }))
  } catch (error) {
    console.error('Sitemap: could not list Kaiju tokens, leaving token pages out:', error)
  }

  // Combine all pages
  const allPages = [...staticPages, ...batchPages, ...blogPages, ...kaijuPages]
  
  
  return allPages
}

// Export revalidate for static generation
export const revalidate = 3600 // Revalidate every hour