// src/app/sitemap.ts - FIXED: Proper trailing slashes and complete page coverage
import { MetadataRoute } from 'next'
import KaijuBatchService from '@/lib/services/KaijuBatchService'
import { getBlogPosts } from '@/lib/contentful'
import { unstable_cache } from 'next/cache'
import { listKaijuTokenIds } from '@/lib/server/kaijuTokens'

// The list is kept for an hour. Only a complete list is stored, and an
// earlier one keeps being used if a refresh fails.
const listTokenIdsCached = unstable_cache(() => listKaijuTokenIds(fetch, 'managed'), ['kaiju-token-ids-v1'], {
  revalidate: 3600,
})

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://cryptokaiju.io'
  
  // Helper to ensure trailing slash
  const withTrailingSlash = (url: string) => url.endsWith('/') ? url : `${url}/`
  
  // Static pages - WITH trailing slashes
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: withTrailingSlash(baseUrl),
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: withTrailingSlash(`${baseUrl}/about`),
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: withTrailingSlash(`${baseUrl}/kaijudex`),
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: withTrailingSlash(`${baseUrl}/my-kaiju`),
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: withTrailingSlash(`${baseUrl}/nft`),
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: withTrailingSlash(`${baseUrl}/faq`),
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: withTrailingSlash(`${baseUrl}/blog`),
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
  ]

  // Dynamic batch pages - WITH trailing slashes
  let batchPages: MetadataRoute.Sitemap = []
  
  try {
    const batches = await KaijuBatchService.getAllBatches()
    
    batchPages = batches.map(batch => ({
      url: withTrailingSlash(`${baseUrl}/kaijudex/${batch.slug}`),
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: batch.featured ? 0.8 : 0.6,
    }))
    
    console.log(`📄 Generated sitemap with ${batchPages.length} batch pages`)
  } catch (error) {
    console.error('❌ Error generating batch pages for sitemap:', error)
  }

  // Blog post pages - WITH trailing slashes
  let blogPages: MetadataRoute.Sitemap = []
  
  try {
    const blogPosts = await getBlogPosts(100) // Get up to 100 blog posts
    
    blogPages = blogPosts.map(post => ({
      url: withTrailingSlash(`${baseUrl}/blog/${post.fields.slug}`),
      lastModified: new Date(post.fields.publishDate || post.sys.updatedAt),
      changeFrequency: 'monthly' as const,
      priority: post.fields.featured ? 0.7 : 0.5,
    }))
    
    console.log(`📄 Generated sitemap with ${blogPages.length} blog pages`)
  } catch (error) {
    console.error('❌ Error generating blog pages for sitemap:', error)
  }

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
  
  console.log(`📄 Generated complete sitemap with ${allPages.length} total pages`)
  
  return allPages
}

// Export revalidate for static generation
export const revalidate = 3600 // Revalidate every hour