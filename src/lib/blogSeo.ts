// src/lib/blogSeo.ts
// Turns a blog post into its page metadata, structured data and feed item.
// Only facts from the post are used; nothing is filled in with made-up values.

import type { Metadata } from 'next'
import { getAssetTitle, getAssetUrl, toStringArray, toStringValue, type BlogPost } from '@/lib/contentful'
import { contentfulFileUrl } from '@/lib/safeUrl'

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://cryptokaiju.io').replace(/\/+$/, '')
const LOGO_PATH = '/images/cryptokaiju-logo.png'
const SHARE_IMAGE_PATH = '/images/og-default.jpg'

export interface BlogPostSummary {
  title: string
  slug: string
  /** Path of the post on this site, with the trailing slash the site uses. */
  path: string
  description?: string
  author?: string
  publishedAt: string
  updatedAt?: string
  tags: string[]
  image?: { url: string; alt: string }
  readingMinutes?: number
}

function isoDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
}

export function blogPostPath(slug: string): string {
  return `/blog/${encodeURIComponent(slug)}/`
}

export function summarizeBlogPost(post: BlogPost): BlogPostSummary {
  const fields = post.fields
  const title = toStringValue(fields.title)
  const slug = toStringValue(fields.slug)
  const description = toStringValue(fields.metaDescription) || toStringValue(fields.excerpt) || undefined
  const imageUrl = contentfulFileUrl(getAssetUrl(fields.featuredImage, { w: 1200, h: 630, fit: 'fill' }))
  const readingMinutes = Number(fields.readingTime)

  return {
    title,
    slug,
    path: blogPostPath(slug),
    description,
    author: toStringValue(fields.author) || undefined,
    publishedAt: isoDate(toStringValue(fields.publishDate)) as string,
    updatedAt: isoDate(post.sys?.updatedAt),
    tags: toStringArray(fields.tags),
    image: imageUrl ? { url: imageUrl, alt: getAssetTitle(fields.featuredImage) || title } : undefined,
    readingMinutes: Number.isFinite(readingMinutes) && readingMinutes > 0 ? Math.round(readingMinutes) : undefined,
  }
}

/** Title, description, canonical address and share image for one post. */
export function blogPostMetadata(post: BlogPostSummary): Metadata {
  const images = post.image
    ? [{ url: post.image.url, width: 1200, height: 630, alt: post.image.alt }]
    : [{ url: SHARE_IMAGE_PATH, width: 1200, height: 630, alt: 'CryptoKaiju' }]

  // A post without a description keeps the site's default one, so the key is
  // only set when there is something to say.
  const description = post.description ? { description: post.description } : {}

  return {
    title: post.title,
    ...description,
    alternates: { canonical: post.path },
    openGraph: {
      type: 'article',
      siteName: 'CryptoKaiju',
      title: post.title,
      ...description,
      url: post.path,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      authors: post.author ? [post.author] : undefined,
      tags: post.tags.length > 0 ? post.tags : undefined,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      ...description,
      images: images.map(image => image.url),
    },
  }
}

/** BlogPosting structured data for one post. Optional facts are left out when the post does not have them. */
export function blogPostStructuredData(post: BlogPostSummary) {
  const url = `${SITE_URL}${post.path}`
  const data: { '@context': string; '@type': string; [key: string]: unknown } = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: post.publishedAt,
    dateModified: post.updatedAt ?? post.publishedAt,
    inLanguage: 'en',
    author: post.author
      ? { '@type': 'Person', name: post.author }
      : { '@type': 'Organization', name: 'CryptoKaiju', url: SITE_URL },
    publisher: {
      '@type': 'Organization',
      name: 'CryptoKaiju',
      logo: { '@type': 'ImageObject', url: `${SITE_URL}${LOGO_PATH}` },
    },
    isPartOf: { '@type': 'Blog', name: 'CryptoKaiju Blog', url: `${SITE_URL}/blog/` },
  }
  if (post.description) data.description = post.description
  if (post.image) data.image = post.image.url
  if (post.tags.length > 0) data.keywords = post.tags.join(', ')
  if (post.readingMinutes) data.timeRequired = `PT${post.readingMinutes}M`
  return data
}

/** Text for an XML element or attribute. */
export function xmlEscape(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** The RSS 2.0 feed for a list of posts, newest first. */
export function buildBlogFeed(posts: BlogPostSummary[], builtAt: Date = new Date()): string {
  const items = posts
    .map(post => {
      const link = `${SITE_URL}${post.path}`
      // The identifier keeps its original form (no trailing slash) so feed
      // readers do not show every existing post again as new.
      const guid = `${SITE_URL}/blog/${post.slug}`
      return `
  <item>
    <title>${xmlEscape(post.title)}</title>${post.description ? `\n    <description>${xmlEscape(post.description)}</description>` : ''}
    <link>${xmlEscape(link)}</link>
    <guid isPermaLink="false">${xmlEscape(guid)}</guid>
    <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>
    <dc:creator>${xmlEscape(post.author || 'CryptoKaiju Team')}</dc:creator>
  </item>`
    })
    .join('')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
  <title>CryptoKaiju Blog</title>
  <description>Latest news, insights, and stories from the CryptoKaiju universe</description>
  <link>${SITE_URL}/blog/</link>
  <language>en-us</language>
  <lastBuildDate>${builtAt.toUTCString()}</lastBuildDate>
  <atom:link href="${SITE_URL}/blog/rss/" rel="self" type="application/rss+xml"/>${items}
</channel>
</rss>
`
}
