// src/lib/seo.ts - FIXED FOR RICH TEXT SUPPORT
import type { Metadata } from 'next'
import type { LocalKaijuBatch } from '@/lib/contentful'
import type { Document } from '@contentful/rich-text-types'

interface SEOConfig {
  title: string
  description: string
  keywords?: string[]
  ogImage?: string
  /** False for pages that should stay out of search results. */
  index?: boolean
}

// Base configuration
const baseConfig = {
  siteName: 'CryptoKaiju',
  siteUrl: 'https://cryptokaiju.io',
  defaultOgImage: '/images/og-default.jpg',
  twitterHandle: '@cryptokaijuio'
}

/**
 * The site layout adds " | CryptoKaiju" to every page title. A title that
 * already names the brand is used as it is, so the brand appears once.
 */
export function pageTitle(title: string): { absolute: string } | string {
  const clean = title.replace(/\s*[|\-–—]\s*CryptoKaiju\s*$/i, '').trim() || baseConfig.siteName
  return /cryptokaiju/i.test(clean) ? { absolute: clean } : clean
}

/** The title as the browser shows it. */
export function renderedTitle(title: string): string {
  const result = pageTitle(title)
  return typeof result === 'string' ? `${result} | ${baseConfig.siteName}` : result.absolute
}

/** Every page address on this site ends with a slash. */
export function canonicalPath(path: string): string {
  const clean = `/${path}`.replace(/\/+/g, '/').replace(/\/$/, '')
  return `${clean}/`
}

// 🆕 NEW: Helper function to extract plain text from rich text or string
function extractPlainText(content: string | Document): string {
  if (typeof content === 'string') {
    return content
  }
  
  // If it's a Document (rich text), extract plain text from all nodes
  if (content && typeof content === 'object' && content.nodeType === 'document') {
    const extractTextFromNode = (node: any): string => {
      if (!node) return ''
      
      // Handle text nodes
      if (node.nodeType === 'text') {
        return node.value || ''
      }
      
      // Handle other nodes with content
      if (node.content && Array.isArray(node.content)) {
        return node.content.map(extractTextFromNode).join('')
      }
      
      return ''
    }
    
    return content.content ? content.content.map(extractTextFromNode).join(' ') : ''
  }
  
  return ''
}

// Page-specific configurations targeting our keywords
export const seoPages: Record<string, SEOConfig> = {
  '/': {
    title: 'CryptoKaiju - Physical NFTs & Connected Collectibles | Blockchain Toys with NFC',
    description: 'World\'s first connected collectibles combining physical toys with NFTs. Each CryptoKaiju features NFC authentication linking your physical collectible to blockchain ownership. Discover unique connected objects.',
    keywords: ['Physical NFTs', 'Connected Objects', 'Connected Collectibles', 'NFC NFTs', 'Blockchain Toys', 'Physical Blockchain Assets'],
  },

  '/about': {
    title: 'About CryptoKaiju - Pioneers of Physical NFTs & Connected Objects Since 2018',
    description: 'Learn how CryptoKaiju created the world\'s first connected collectibles. We bridge physical toys with blockchain technology through NFC chips, creating unique physical NFTs.',
    keywords: ['Physical NFTs History', 'Connected Objects Pioneer', 'NFC Collectibles', 'Blockchain Innovation'],
  },

  '/kaijudex': {
    title: 'Kaijudex - Complete Physical NFT Collection | Connected Objects Database',
    description: 'Explore all CryptoKaiju connected collectibles. Browse physical NFTs with NFC authentication, unique traits, and blockchain verification. Find rare connected objects.',
    keywords: ['Physical NFT Collection', 'Connected Collectibles Database', 'NFC Verified Objects'],
  },

  // Shows the visitor's own wallet, so there is nothing for a search engine to list.
  '/my-kaiju': {
    title: 'My Kaiju Collection - Your Physical NFTs & Connected Objects Portfolio',
    description: 'View your CryptoKaiju. Manage physical NFTs with blockchain verification, check NFC authentication status, and track your collection of connected collectibles.',
    keywords: ['Physical NFT Portfolio', 'Connected Objects Collection', 'NFC Authentication Dashboard'],
    index: false,
  },

  '/nft': {
    title: 'NFT Lookup - Verify your CryptoKaiju Physical NFTs',
    description: 'Search and verify CryptoKaiju physical NFTs by token ID or NFC chip. Instantly verify Kaiju authenticity and provenance and view blockchain ownership, and explore connected collectible details.',
    keywords: ['Physical NFT Verification', 'Connected Objects Search', 'NFC Authentication', 'Blockchain Verification'],
  },

  '/faq': {
    title: 'CryptoKaiju FAQs',
    description: 'Learn how CryptoKaiju connected collectibles work and why they matter in our FAQs section.',
    keywords: ['Physical NFTs FAQ', 'Connected Objects Questions', 'NFC Collectibles Help'],
  },

  '/privacy': {
    title: 'Privacy Policy',
    description:
      'What personal information CryptoKaiju collects, why, which services receive it, and the choices and rights you have.',
  },

  '/terms': {
    title: 'Terms & Conditions',
    description: 'The terms and conditions for using cryptokaiju.io and buying CryptoKaiju collectibles.',
  },

  // The shipping form after a mint: personal to the buyer, not for search results.
  '/success': {
    title: 'Claim Your Physical Collectibles',
    description: 'Enter shipping details for the physical collectibles that come with your CryptoKaiju.',
    index: false,
  },

  '/admin/batch': {
    title: 'Batch Admin',
    description: 'Sign-in page for setting up a new batch of CryptoKaiju.',
    index: false,
  },
}

// Generate metadata for any page
export function generatePageMetadata(path: string, customConfig?: Partial<SEOConfig>): Metadata {
  const pageConfig = seoPages[path] || seoPages['/'] // Fallback to homepage
  const config = { ...pageConfig, ...customConfig }

  const fullTitle = renderedTitle(config.title)
  // Relative addresses are completed from the layout's metadataBase.
  const canonical = canonicalPath(path)
  const image = config.ogImage || baseConfig.defaultOgImage

  return {
    title: pageTitle(config.title),
    description: config.description,
    ...(config.keywords?.length ? { keywords: config.keywords.join(', ') } : {}),

    openGraph: {
      title: fullTitle,
      description: config.description,
      url: canonical,
      siteName: baseConfig.siteName,
      type: 'website',
      images: [{ url: image, width: 1200, height: 630, alt: fullTitle }],
    },

    twitter: {
      card: 'summary_large_image',
      site: baseConfig.twitterHandle,
      title: fullTitle,
      description: config.description,
      images: [image],
    },

    alternates: { canonical },

    robots:
      config.index === false
        ? { index: false, follow: true }
        : {
            index: true,
            follow: true,
            googleBot: {
              index: true,
              follow: true,
              'max-video-preview': -1,
              'max-image-preview': 'large',
              'max-snippet': -1,
            },
          },
  }
}

// 🆕 UPDATED: Enhanced batch metadata generation with rich text support
export function generateBatchMetadata(batch: LocalKaijuBatch): Metadata {
  // Use Contentful SEO fields if available, otherwise generate from batch data
  const seoTitle = batch.seo?.title || `${batch.name} - ${batch.type} Collectible`
  
  // 🆕 FIXED: Extract plain text from characterDescription whether it's string or Document
  const characterDescriptionText = extractPlainText(batch.characterDescription)
  const seoDescription = batch.seo?.description || 
    `Discover ${batch.name}, a ${batch.rarity.toLowerCase()} ${batch.type.toLowerCase()} collectible from CryptoKaiju. ${batch.essence}. ${characterDescriptionText.substring(0, 100)}...`
  
  const seoKeywords = batch.seo?.keywords?.length ? batch.seo.keywords : [
    'Physical NFT',
    'Connected Collectible',
    'NFC Authentication',
    batch.name,
    batch.type,
    batch.rarity,
    'CryptoKaiju'
  ]
  
  // Open Graph
  const ogTitle = batch.seo?.openGraph?.title || renderedTitle(seoTitle)
  const ogDescription = batch.seo?.openGraph?.description || seoDescription
  const ogImage = batch.seo?.openGraph?.image || 
    batch.images.physical[0] || 
    (typeof batch.images.nft === 'string' ? batch.images.nft : batch.images.nft?.[0]) ||
    baseConfig.defaultOgImage
  
  // Twitter
  const twitterTitle = batch.seo?.twitter?.title || ogTitle
  const twitterDescription = batch.seo?.twitter?.description || ogDescription
  
  const canonicalUrl = `${baseConfig.siteUrl}/kaijudex/${batch.slug}/`
  
  return {
    title: pageTitle(seoTitle),
    description: seoDescription,
    keywords: seoKeywords.join(', '),
    
    // Open Graph - Use 'website' instead of 'product' (Next.js doesn't support 'product')
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonicalUrl,
      siteName: baseConfig.siteName,
      type: 'website', // FIXED: Use valid Next.js OpenGraph type
      images: [
        {
          url: ogImage.startsWith('http') ? ogImage : `${baseConfig.siteUrl}${ogImage}`,
          width: 1200,
          height: 630,
          alt: batch.name
        }
      ]
    },
    
    // Twitter
    twitter: {
      card: 'summary_large_image',
      site: baseConfig.twitterHandle,
      title: twitterTitle,
      description: twitterDescription,
      images: [ogImage.startsWith('http') ? ogImage : `${baseConfig.siteUrl}${ogImage}`]
    },
    
    // Canonical
    alternates: {
      canonical: canonicalUrl
    },
    
    // Robots
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    }
  }
}

/** True for a real currency code such as GBP or USD. "ETH" is not one. */
export function isIsoCurrency(code: unknown): code is string {
  if (typeof code !== 'string' || !/^[A-Z]{3}$/.test(code)) return false
  try {
    const supported = (Intl as unknown as { supportedValuesOf(key: string): string[] }).supportedValuesOf('currency')
    return supported.includes(code)
  } catch {
    return false
  }
}

/**
 * The price of a batch, when it has one that can be stated: an amount above
 * zero in a real currency. null otherwise. Nothing is assumed: a batch priced
 * in ETH, or with no price entered, has no price here.
 */
export function batchPrice(batch: LocalKaijuBatch): { amount: number; currency: string } | null {
  const amount = Number(batch.productInfo?.price)
  const currency = batch.productInfo?.currency?.trim().toUpperCase()
  if (!Number.isFinite(amount) || amount <= 0 || !isIsoCurrency(currency)) return null
  return { amount, currency }
}

/** "new", "used" or "refurbished" when the CMS says so, otherwise null. */
function batchCondition(batch: LocalKaijuBatch): 'new' | 'used' | 'refurbished' | null {
  const condition = batch.productInfo?.condition?.trim().toLowerCase()
  return condition === 'new' || condition === 'used' || condition === 'refurbished' ? condition : null
}

/**
 * Product details for link previews (price, availability, brand), as extra
 * tags in the document head. The values are the ones the Open Graph product
 * vocabulary defines: "instock" or "oos", "new" / "used" / "refurbished".
 */
export function batchProductMeta(batch: LocalKaijuBatch): Record<string, string> {
  const info = batch.productInfo
  const meta: Record<string, string> = {
    'product:availability': batch.availability === 'Mintable' ? 'instock' : 'oos',
    'product:category': 'Collectibles',
    'product:brand': info?.brand || 'CryptoKaiju',
  }
  const condition = batchCondition(batch)
  if (condition) meta['product:condition'] = condition
  const price = batchPrice(batch)
  if (price) {
    meta['product:price:amount'] = String(price.amount)
    meta['product:price:currency'] = price.currency
  }
  if (info?.gtin) meta['product:retailer_item_id'] = info.gtin
  if (info?.mpn) meta['product:item_group_id'] = info.mpn
  if (batch.series?.isPartOfSeries && batch.series.name) meta['article:section'] = batch.series.name
  return Object.fromEntries(Object.entries(meta).filter(([, value]) => typeof value === 'string' && value.trim() !== ''))
}

/** Drops keys whose value is missing or blank, so no empty fields are published. */
function withoutBlanks<T extends Record<string, unknown>>(record: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  ) as Partial<T>
}

const CONDITION_URL = {
  new: 'https://schema.org/NewCondition',
  used: 'https://schema.org/UsedCondition',
  refurbished: 'https://schema.org/RefurbishedCondition',
} as const

/**
 * Data about a batch for search engines.
 *
 * A batch with a price in a real currency is described as a product on offer.
 * One without (priced in ETH, or no longer sold here) is described as a
 * creative work: search engines reject a product that has no price, and a
 * made-up price would be worse.
 */
export function generateBatchStructuredData(batch: LocalKaijuBatch): object {
  const url = `${baseConfig.siteUrl}/kaijudex/${batch.slug}/`
  const description = extractPlainText(batch.characterDescription)
  const image = batch.images.physical[0] || (typeof batch.images.nft === 'string' ? batch.images.nft : batch.images.nft?.[0])
  const series =
    batch.series?.isPartOfSeries && batch.series.name
      ? withoutBlanks({
          '@type': 'CreativeWorkSeries',
          name: batch.series.name,
          description: extractPlainText(batch.series.description || ''),
        })
      : undefined
  const price = batchPrice(batch)

  if (!price) {
    return withoutBlanks({
      '@context': 'https://schema.org',
      '@type': 'CreativeWork',
      // Its own id, so it is not taken for the web page it is shown on.
      '@id': `${url}#batch`,
      name: batch.name,
      description,
      image,
      url,
      creator: { '@type': 'Organization', name: 'CryptoKaiju', url: baseConfig.siteUrl },
      identifier: { '@type': 'PropertyValue', name: 'CryptoKaiju batch', value: `CK-${batch.id}` },
      material: batch.type,
      keywords: [batch.rarity, batch.type, 'NFC chip', 'Ethereum NFT'].filter(Boolean).join(', '),
      isPartOf: series,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    })
  }

  const condition = batchCondition(batch)
  return withoutBlanks({
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${url}#batch`,
    name: batch.name,
    description,
    image,
    brand: { '@type': 'Brand', name: batch.productInfo?.brand || 'CryptoKaiju' },
    manufacturer: { '@type': 'Organization', name: batch.productInfo?.manufacturer || 'CryptoKaiju' },
    category: 'Collectibles',
    sku: `CK-${batch.id}`,
    gtin: batch.productInfo?.gtin,
    mpn: batch.productInfo?.mpn,
    url,
    offers: withoutBlanks({
      '@type': 'Offer',
      url,
      price: price.amount,
      priceCurrency: price.currency,
      availability: batch.availability === 'Mintable' ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: condition ? CONDITION_URL[condition] : undefined,
      seller: { '@type': 'Organization', name: 'CryptoKaiju' },
    }),
    additionalProperty: [
      { '@type': 'PropertyValue', name: 'Rarity', value: batch.rarity },
      { '@type': 'PropertyValue', name: 'Type', value: batch.type },
      ...(batch.estimatedSupply ? [{ '@type': 'PropertyValue', name: 'Estimated Supply', value: batch.estimatedSupply }] : []),
      { '@type': 'PropertyValue', name: 'Authentication Method', value: 'NFC Chip + Blockchain' },
    ],
    isPartOf: series,
  })
}
