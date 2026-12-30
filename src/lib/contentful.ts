// src/lib/contentful.ts - UPDATED WITH CORRECT FIELD TYPES FOR KAIJU BATCHES
import type {
  Asset,
  AssetFile,
  Entry,
  EntryFieldTypes,
  EntrySkeletonType,
} from 'contentful'
import type { Document } from '@contentful/rich-text-types'

/* ------------------------------------------------------------------ */
/*  Environment setup                                                 */
/* ------------------------------------------------------------------ */

/** The Contentful settings this site needs are missing. */
export class ContentfulConfigError extends Error {
  constructor() {
    super('Contentful is not configured: set CONTENTFUL_SPACE_ID and CONTENTFUL_ACCESS_TOKEN')
    this.name = 'ContentfulConfigError'
  }
}

/** Contentful could not be reached, or it refused the request. */
export class ContentfulUnavailableError extends Error {
  readonly cause?: unknown

  constructor(message: string, cause?: unknown) {
    super(message)
    this.name = 'ContentfulUnavailableError'
    this.cause = cause
  }
}

export function hasContentfulSettings(): boolean {
  return Boolean(process.env.CONTENTFUL_SPACE_ID && process.env.CONTENTFUL_ACCESS_TOKEN)
}

/**
 * CI builds the site without content credentials. With
 * ALLOW_EMPTY_CONTENT=true and no Contentful settings, content calls return
 * "no content" instead of failing. The switch is ignored for production
 * deployments, and it never hides a failed request.
 */
export function isEmptyContentAllowed(): boolean {
  return process.env.ALLOW_EMPTY_CONTENT === 'true' && process.env.VERCEL_ENV !== 'production'
}

// Only create client on server side using dynamic import
let contentfulClient: any = null

async function getContentfulClient() {
  if (!contentfulClient) {
    // Dynamic import to avoid including contentful in client bundle
    const { createClient } = await import('contentful')

    contentfulClient = createClient({
      space: process.env.CONTENTFUL_SPACE_ID as string,
      accessToken: process.env.CONTENTFUL_ACCESS_TOKEN as string,
      host:
        process.env.CONTENTFUL_PREVIEW === 'true'
          ? 'preview.contentful.com'
          : 'cdn.contentful.com',
    })
  }

  return contentfulClient
}

/* ------------------------------------------------------------------ */
/*  Content models                                                    */
/* ------------------------------------------------------------------ */

export interface ImageGallerySkeleton extends EntrySkeletonType {
  contentTypeId: 'imageGallery'
  fields: {
    title: EntryFieldTypes.Text
    galleryStyle: EntryFieldTypes.Symbol // 'two-column' | 'grid' | 'carousel' | 'masonry'
    images: EntryFieldTypes.Array<EntryFieldTypes.AssetLink | any>
    captions?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>
  }
}

export interface ProductShowcaseSkeleton extends EntrySkeletonType {
  contentTypeId: 'productShowcase'
  fields: {
    name: EntryFieldTypes.Text
    description: EntryFieldTypes.Text
    image: EntryFieldTypes.AssetLink | any
    price?: EntryFieldTypes.Text
    mintPrice?: EntryFieldTypes.Text
    status: EntryFieldTypes.Symbol // 'available' | 'sold-out' | 'coming-soon' | 'minting'
    mintUrl?: EntryFieldTypes.Symbol
    collectionName?: EntryFieldTypes.Symbol
    rarity?: EntryFieldTypes.Symbol
    edition?: EntryFieldTypes.Text
    specifications?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>
  }
}

export interface VideoEmbedSkeleton extends EntrySkeletonType {
  contentTypeId: 'videoEmbed'
  fields: {
    title: EntryFieldTypes.Text
    videoUrl: EntryFieldTypes.Symbol // YouTube, Vimeo, etc.
    thumbnail?: EntryFieldTypes.AssetLink | any
    description?: EntryFieldTypes.Text
    autoplay?: EntryFieldTypes.Boolean
  }
}

export interface SocialEmbedSkeleton extends EntrySkeletonType {
  contentTypeId: 'socialEmbed'
  fields: {
    platform: EntryFieldTypes.Symbol // 'twitter' | 'instagram' | 'discord' | 'tiktok'
    embedUrl: EntryFieldTypes.Symbol
    caption?: EntryFieldTypes.Text
    showCaption?: EntryFieldTypes.Boolean
  }
}

export interface BlogPostSkeleton extends EntrySkeletonType {
  contentTypeId: 'blogpost'
  fields: {
    title: EntryFieldTypes.Text
    slug: EntryFieldTypes.Symbol
    excerpt: EntryFieldTypes.Text
    content: Document
    featuredImage?: EntryFieldTypes.AssetLink | any
    author: EntryFieldTypes.Symbol
    publishDate: EntryFieldTypes.Date
    tags?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>
    metaDescription?: EntryFieldTypes.Text
    readingTime?: EntryFieldTypes.Number
    featured?: EntryFieldTypes.Boolean
    // Gallery references (optional, for backward compatibility)
    galleries?: EntryFieldTypes.Array<EntryFieldTypes.EntryLink<ImageGallerySkeleton>>
  }
}

export interface AuthorSkeleton extends EntrySkeletonType {
  contentTypeId: 'author'
  fields: {
    name: EntryFieldTypes.Symbol
    bio?: EntryFieldTypes.Text
    avatar?: EntryFieldTypes.AssetLink | any
    socialLinks?: EntryFieldTypes.Object
  }
}

// 🆕 UPDATED: Fixed Kaiju Batch Content Model to match actual Contentful fields
export interface KaijuBatchSkeleton extends EntrySkeletonType {
  contentTypeId: 'kaijuBatch'
  fields: {
    batchId: EntryFieldTypes.Symbol  // Symbol in Contentful
    slug: EntryFieldTypes.Symbol
    name: EntryFieldTypes.Symbol     // Symbol in Contentful
    type: EntryFieldTypes.Symbol
    rarity: EntryFieldTypes.Symbol
    essence: EntryFieldTypes.Symbol
    availability: EntryFieldTypes.Symbol
    colors?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>
    
    // Rich Text fields - MADE OPTIONAL since they're missing from entries
    characterDescription?: EntryFieldTypes.RichText // Made optional
    physicalDescription?: EntryFieldTypes.RichText // Optional since not required in Contentful
    habitat?: EntryFieldTypes.RichText
    productionNotes?: EntryFieldTypes.RichText
    
    // Other text/symbol fields
    materials?: EntryFieldTypes.Text
    dimensions?: EntryFieldTypes.Symbol
    features?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>
    packagingStyle?: EntryFieldTypes.Symbol
    
    estimatedSupply: EntryFieldTypes.Integer  // Integer in Contentful
    discoveredDate: EntryFieldTypes.Date     // Date in Contentful
    secondaryMarketUrl?: EntryFieldTypes.Symbol
    backgroundColor?: EntryFieldTypes.Symbol
    
    // Image fields
    physicalImages?: EntryFieldTypes.Array<EntryFieldTypes.AssetLink | any>
    nftImages?: EntryFieldTypes.Array<EntryFieldTypes.AssetLink | any>
    lifestyleImages?: EntryFieldTypes.Array<EntryFieldTypes.AssetLink | any>
    detailImages?: EntryFieldTypes.Array<EntryFieldTypes.AssetLink | any>
    conceptImages?: EntryFieldTypes.Array<EntryFieldTypes.AssetLink | any>
    packagingImages?: EntryFieldTypes.Array<EntryFieldTypes.AssetLink | any>
    
    // SEO fields
    seoTitle?: EntryFieldTypes.Symbol
    seoDescription?: EntryFieldTypes.Text
    seoKeywords?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>
    openGraphTitle?: EntryFieldTypes.Symbol
    openGraphDescription?: EntryFieldTypes.Text
    openGraphImage?: EntryFieldTypes.AssetLink | any
    twitterTitle?: EntryFieldTypes.Symbol
    twitterDescription?: EntryFieldTypes.Text
    
    // Product fields
    featured?: EntryFieldTypes.Boolean
    productManufacturer?: EntryFieldTypes.Symbol
    productPrice?: EntryFieldTypes.Number
    productCurrency?: EntryFieldTypes.Symbol
    productCondition?: EntryFieldTypes.Symbol
    productAvailability?: EntryFieldTypes.Symbol
    productBrand?: EntryFieldTypes.Symbol
    productGtin?: EntryFieldTypes.Symbol
    productMpn?: EntryFieldTypes.Symbol
    marketingTagline?: EntryFieldTypes.Symbol
    
    collectorsNote?: EntryFieldTypes.RichText
    featuredPriority?: EntryFieldTypes.Integer
    isPartOfSeries?: EntryFieldTypes.Boolean
    seriesName?: EntryFieldTypes.Symbol
    seriesDescription?: EntryFieldTypes.RichText
    seriesPosition?: EntryFieldTypes.Integer
  }
}

// Type exports
export type ImageGallery = Entry<ImageGallerySkeleton, undefined, string>
export type ProductShowcase = Entry<ProductShowcaseSkeleton, undefined, string>
export type VideoEmbed = Entry<VideoEmbedSkeleton, undefined, string>
export type SocialEmbed = Entry<SocialEmbedSkeleton, undefined, string>
export type BlogPost = Entry<BlogPostSkeleton, undefined, string>
export type Author = Entry<AuthorSkeleton, undefined, string>
export type KaijuBatch = Entry<KaijuBatchSkeleton, undefined, string>

// Field types
export type BlogPostFields = BlogPostSkeleton['fields']
export type AuthorFields = AuthorSkeleton['fields']
export type ImageGalleryFields = ImageGallerySkeleton['fields']
export type ProductShowcaseFields = ProductShowcaseSkeleton['fields']
export type VideoEmbedFields = VideoEmbedSkeleton['fields']
export type SocialEmbedFields = SocialEmbedSkeleton['fields']
export type KaijuBatchFields = KaijuBatchSkeleton['fields']

// Re-export Asset type for use in components
export type { Asset } from 'contentful'

/* ------------------------------------------------------------------ */
/*  Localisation helpers                                              */
/* ------------------------------------------------------------------ */

type LocalizedAssetFile = { [locale: string]: AssetFile | undefined }

function isLocalizedFile(
  file: AssetFile | LocalizedAssetFile,
): file is LocalizedAssetFile {
  return typeof file === 'object' && file && !('url' in file)
}

function unwrapLocalizedFile(
  file: AssetFile | LocalizedAssetFile,
): AssetFile | undefined {
  if (isLocalizedFile(file)) {
    const firstLocale = Object.keys(file)[0]
    return file[firstLocale]
  }
  return file
}

function extractLocalizedValue(field: any): any {
  if (!field) return null

  if (
    typeof field !== 'object' ||
    field.nodeType ||
    Array.isArray(field)
  ) {
    return field
  }

  /* Field looks like { "en US": value } */
  const keys = Object.keys(field)
  if (keys.length > 0 && !field.url && !field.sys) {
    return field[keys[0]]
  }

  return field
}

// Export for use in other components
export { extractLocalizedValue }

/* ------------------------------------------------------------------ */
/*  Asset helpers                                                     */
/* ------------------------------------------------------------------ */

export function getAssetUrl(
  asset: Asset | EntryFieldTypes.AssetLink | any | undefined,
  options?: { w?: number; h?: number; fit?: string },
): string | null {
  if (!asset) return null
  
  // Handle unresolved links
  if (asset.sys && asset.sys.type === 'Link') {
    return null // Can't get URL from unresolved link
  }
  
  // Handle both Asset and AssetLink types
  const assetFields = asset.fields
  if (!assetFields?.file) return null

  const fileData = unwrapLocalizedFile(assetFields.file)
  if (!fileData?.url) return null

  const baseUrl = `https:${fileData.url}`

  if (options) {
    const params = new URLSearchParams()
    if (options.w) params.set('w', options.w.toString())
    if (options.h) params.set('h', options.h.toString())
    if (options.fit) params.set('fit', options.fit)
    const query = params.toString()
    return query ? `${baseUrl}?${query}` : baseUrl
  }

  return baseUrl
}

export function getAssetTitle(asset: Asset | EntryFieldTypes.AssetLink | any | undefined): string {
  if (!asset) return ''
  
  // Handle unresolved links
  if (asset.sys && asset.sys.type === 'Link') {
    return '' // Can't get title from unresolved link
  }
  
  if (!asset.fields) return ''

  const pick = (field: any): string => {
    if (!field) return ''
    if (typeof field === 'string') return field
    if (typeof field === 'object') {
      const firstLocale = Object.keys(field)[0]
      return field[firstLocale] || ''
    }
    return ''
  }

  return pick(asset.fields.title) || pick(asset.fields.description)
}

/* ------------------------------------------------------------------ */
/*  Utility helpers                                                   */
/* ------------------------------------------------------------------ */

export function toStringValue(value: any): string {
  if (value == null) return ''
  const extracted = extractLocalizedValue(value)
  if (extracted == null) return ''
  if (typeof extracted === 'string') return extracted
  if (typeof extracted === 'object' && extracted.toString)
    return extracted.toString()
  return String(extracted)
}

export function toStringArray(value: any): string[] {
  if (!value) return []
  const extracted = extractLocalizedValue(value)
  if (!Array.isArray(extracted)) return []
  return extracted.map(toStringValue).filter(Boolean)
}

export function toAssetArray(value: any): Asset[] {
  if (!value) return []
  const extracted = extractLocalizedValue(value)
  if (!Array.isArray(extracted)) return []
  return extracted.filter(item => {
    // Skip unresolved links
    if (item && item.sys && item.sys.type === 'Link') {
      return false
    }
    // Handle both direct Asset objects and AssetLink references
    if (item && item.fields && item.fields.file) {
      return true // Direct Asset
    }
    if (item && item.sys && item.sys.type === 'Asset' && item.fields && item.fields.file) {
      return true // AssetLink resolved to Asset
    }
    return false
  })
}

// Helper function to extract rich text or fallback to string
export function extractRichTextOrString(field: any): string | Document {
  if (!field) return ''
  
  const extracted = extractLocalizedValue(field)
  
  // Check if it's a rich text document
  if (extracted && typeof extracted === 'object' && extracted.nodeType === 'document') {
    return extracted as Document
  }
  
  // Otherwise treat as string
  return toStringValue(field)
}

/* ------------------------------------------------------------------ */
/*  Type guards                                                       */
/* ------------------------------------------------------------------ */

export function isValidBlogPost(entry: any): entry is BlogPost {
  const isValid = (
    entry &&
    typeof entry === 'object' &&
    entry.fields &&
    entry.fields.title &&
    entry.fields.slug &&
    entry.fields.excerpt &&
    entry.fields.author &&
    entry.fields.publishDate &&
    // Only validate content structure if content exists (it's optional)
    (!entry.fields.content || (
      entry.fields.content.nodeType === 'document' &&
      Array.isArray(entry.fields.content.content)
    ))
  )
  
  // Debug logging for invalid posts
  if (!isValid && process.env.NODE_ENV === 'development') {
    console.log('Invalid blog post:', {
      hasEntry: !!entry,
      hasFields: !!entry?.fields,
      hasTitle: !!entry?.fields?.title,
      hasSlug: !!entry?.fields?.slug,
      hasExcerpt: !!entry?.fields?.excerpt,
      hasAuthor: !!entry?.fields?.author,
      hasPublishDate: !!entry?.fields?.publishDate,
      entry: entry
    })
  }
  
  return isValid
}

export function isValidImageGallery(entry: any): entry is ImageGallery {
  return (
    entry &&
    typeof entry === 'object' &&
    entry.fields &&
    entry.fields.title &&
    entry.fields.galleryStyle &&
    entry.fields.images &&
    Array.isArray(extractLocalizedValue(entry.fields.images))
  )
}

export function isValidProductShowcase(entry: any): entry is ProductShowcase {
  return (
    entry &&
    typeof entry === 'object' &&
    entry.fields &&
    entry.fields.name &&
    entry.fields.description &&
    entry.fields.status
  )
}

export function isValidVideoEmbed(entry: any): entry is VideoEmbed {
  return (
    entry &&
    typeof entry === 'object' &&
    entry.fields &&
    entry.fields.title &&
    entry.fields.videoUrl
  )
}

export function isValidSocialEmbed(entry: any): entry is SocialEmbed {
  return (
    entry &&
    typeof entry === 'object' &&
    entry.fields &&
    entry.fields.platform &&
    entry.fields.embedUrl
  )
}

export function isValidDocument(content: any): content is Document {
  return (
    content &&
    typeof content === 'object' &&
    content.nodeType === 'document' &&
    Array.isArray(content.content) &&
    content.data !== undefined
  )
}

// 🆕 FIXED: More lenient Kaiju Batch type guard - characterDescription is now optional
export function isValidKaijuBatch(entry: any): entry is KaijuBatch {
  const isValid = (
    entry &&
    typeof entry === 'object' &&
    entry.fields &&
    entry.fields.batchId &&
    entry.fields.slug &&
    entry.fields.name &&
    entry.fields.type &&
    entry.fields.rarity &&
    entry.fields.estimatedSupply !== undefined &&
    entry.fields.discoveredDate
    // ❌ REMOVED: entry.fields.characterDescription requirement (now optional)
  )
  
  // Debug logging for validation results
  if (!isValid && process.env.NODE_ENV === 'development') {
    console.log('❌ Batch validation failed:', {
      hasEntry: !!entry,
      hasFields: !!entry?.fields,
      hasBatchId: !!entry?.fields?.batchId,
      hasSlug: !!entry?.fields?.slug,
      hasName: !!entry?.fields?.name,
      hasType: !!entry?.fields?.type,
      hasRarity: !!entry?.fields?.rarity,
      hasCharDesc: !!entry?.fields?.characterDescription,
      hasSupply: entry?.fields?.estimatedSupply !== undefined,
      hasDate: !!entry?.fields?.discoveredDate,
      availableFields: Object.keys(entry?.fields || {}),
      discoveredDateType: typeof entry?.fields?.discoveredDate,
      discoveredDateValue: entry?.fields?.discoveredDate
    })
  }
  
  return isValid
}

/* ------------------------------------------------------------------ */
/*  Local Kaiju Batch Interface                                      */
/* ------------------------------------------------------------------ */

export interface LocalKaijuBatch {
  id: string
  slug: string
  name: string
  type: 'Plush' | 'Vinyl'
  rarity: 'Common' | 'Rare' | 'Ultra Rare' | 'Legendary'
  essence: string
  availability: 'Secondary' | 'Mintable'
  colors: string[]
  
  // Support both string and Document types for rich text fields
  characterDescription: string | Document
  physicalDescription: string | Document
  
  images: {
    physical: string[]        
    nft?: string | string[]  // Enhanced to support both single and multiple NFT images
    lifestyle: string[]      
    detail: string[]         
    concept: string[]        
    packaging: string[]      
  }
  
  // Support both string and Document types for rich text fields
  habitat?: string | Document
  productionNotes?: string | Document
  
  // Keep as strings (short content)
  materials?: string           
  dimensions?: string         
  features?: string[]         
  packagingStyle?: string     
  
  estimatedSupply: number
  discoveredDate: string
  secondaryMarketUrl?: string
  backgroundColor?: string
  
  // SEO FIELDS organized in logical groups
  seo?: {
    title?: string
    description?: string
    keywords?: string[]
    openGraph?: {
      title?: string
      description?: string
      image?: string
    }
    twitter?: {
      title?: string
      description?: string
    }
  }
  
  // PRODUCT INFORMATION FIELDS
  featured?: boolean
  productInfo?: {
    manufacturer?: string
    price?: number
    currency?: string
    condition?: string
    availability?: string
    brand?: string
    gtin?: string
    mpn?: string
  }
  
  // MARKETING FIELDS
  marketing?: {
    tagline?: string
    collectorsNote?: string | Document
    featuredPriority?: number
  }
  
  // SERIES FIELDS
  series?: {
    isPartOfSeries?: boolean
    name?: string
    description?: string | Document
    position?: number
  }
}

/**
 * 🆕 FIXED: Convert Contentful KaijuBatch to LocalKaijuBatch with graceful handling of missing fields
 */
export function convertContentfulBatchToLocal(batch: KaijuBatch): LocalKaijuBatch {
  const fields = batch.fields
  
  // Helper function to format date fields
  const formatDateField = (dateValue: any): string => {
    if (!dateValue) return ''
    
    // Handle both string and Date objects
    const date = new Date(dateValue)
    if (isNaN(date.getTime())) return String(dateValue) // Fallback to string if invalid date
    
    // Format as YYYY.MM.DD
    return date.toISOString().split('T')[0].replace(/-/g, '.')
  }
  
  // Enhanced NFT image handling with backward compatibility
  const getNftImages = (): string | string[] | undefined => {
    // Use nftImages array if available
    if (fields.nftImages) {
      const nftImageUrls = toAssetArray(fields.nftImages)
        .map(asset => getAssetUrl(asset) || '')
        .filter(Boolean)
      
      if (nftImageUrls.length > 0) {
        return nftImageUrls.length === 1 ? nftImageUrls[0] : nftImageUrls
      }
    }
    
    return undefined
  }
  
  // Helper to create fallback descriptions
  const name = toStringValue(fields.name)
  const type = toStringValue(fields.type)
  const rarity = toStringValue(fields.rarity)
  const essence = toStringValue(fields.essence)
  
  return {
    id: toStringValue(fields.batchId),
    slug: toStringValue(fields.slug),
    name: name,
    type: type as 'Plush' | 'Vinyl',
    rarity: rarity as 'Common' | 'Rare' | 'Ultra Rare' | 'Legendary',
    essence: essence,
    availability: toStringValue(fields.availability) as 'Secondary' | 'Mintable',
    colors: toStringArray(fields.colors),
    
    // 🆕 FIXED: Handle missing characterDescription gracefully
    characterDescription: fields.characterDescription 
      ? extractRichTextOrString(fields.characterDescription)
      : `Discover ${name}, a ${rarity.toLowerCase()} ${type.toLowerCase()} collectible from the CryptoKaiju universe. Embodying the essence of ${essence}, this unique collectible represents a perfect fusion of physical craftsmanship and digital innovation.`,
    
    physicalDescription: fields.physicalDescription 
      ? extractRichTextOrString(fields.physicalDescription)
      : `This ${type.toLowerCase()} collectible captures the essence of ${essence} in premium collectible form. Each piece is crafted with attention to detail and represents a unique entry in the CryptoKaiju collection.`,
    
    images: {
      physical: toAssetArray(fields.physicalImages || []).map(asset => getAssetUrl(asset) || '').filter(Boolean),
      nft: getNftImages(),
      lifestyle: toAssetArray(fields.lifestyleImages || []).map(asset => getAssetUrl(asset) || '').filter(Boolean),
      detail: toAssetArray(fields.detailImages || []).map(asset => getAssetUrl(asset) || '').filter(Boolean),
      concept: toAssetArray(fields.conceptImages || []).map(asset => getAssetUrl(asset) || '').filter(Boolean),
      packaging: toAssetArray(fields.packagingImages || []).map(asset => getAssetUrl(asset) || '').filter(Boolean),
    },
    
    // Rich text fields with fallbacks
    habitat: fields.habitat 
      ? extractRichTextOrString(fields.habitat)
      : undefined,
    productionNotes: fields.productionNotes 
      ? extractRichTextOrString(fields.productionNotes)
      : undefined,
    
    // Regular strings
    materials: toStringValue(fields.materials),
    dimensions: toStringValue(fields.dimensions),
    features: toStringArray(fields.features),
    packagingStyle: toStringValue(fields.packagingStyle),
    
    estimatedSupply: Number(fields.estimatedSupply) || 0,
    discoveredDate: formatDateField(fields.discoveredDate),
    secondaryMarketUrl: toStringValue(fields.secondaryMarketUrl),
    backgroundColor: toStringValue(fields.backgroundColor),
    
    // SEO FIELDS with proper organization
    seo: {
      title: toStringValue(fields.seoTitle),
      description: toStringValue(fields.seoDescription),
      keywords: toStringArray(fields.seoKeywords),
      openGraph: {
        title: toStringValue(fields.openGraphTitle),
        description: toStringValue(fields.openGraphDescription),
        image: getAssetUrl(fields.openGraphImage) || undefined
      },
      twitter: {
        title: toStringValue(fields.twitterTitle),
        description: toStringValue(fields.twitterDescription)
      }
    },
    
    // FEATURED STATUS
    featured: fields.featured || false,
    
    // PRODUCT INFORMATION
    productInfo: {
      manufacturer: toStringValue(fields.productManufacturer),
      price: fields.productPrice ? Number(fields.productPrice) : undefined,
      currency: toStringValue(fields.productCurrency),
      condition: toStringValue(fields.productCondition),
      availability: toStringValue(fields.productAvailability),
      brand: toStringValue(fields.productBrand),
      gtin: toStringValue(fields.productGtin),
      mpn: toStringValue(fields.productMpn)
    },
    
    // MARKETING INFORMATION
    marketing: {
      tagline: toStringValue(fields.marketingTagline),
      collectorsNote: fields.collectorsNote 
        ? extractRichTextOrString(fields.collectorsNote)
        : undefined,
      featuredPriority: fields.featuredPriority ? Number(fields.featuredPriority) : undefined
    },
    
    // SERIES INFORMATION
    series: {
      isPartOfSeries: fields.isPartOfSeries || false,
      name: toStringValue(fields.seriesName),
      description: fields.seriesDescription 
        ? extractRichTextOrString(fields.seriesDescription)
        : undefined,
      position: fields.seriesPosition ? Number(fields.seriesPosition) : undefined
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Internal helper                                                   */
/* ------------------------------------------------------------------ */

function sortPostsNewestFirst(items: BlogPost[]): BlogPost[] {
  return items.sort(
    (a, b) =>
      new Date(b.fields.publishDate).getTime() -
      new Date(a.fields.publishDate).getTime(),
  )
}

let warnedAboutEmptyContent = false

/** A short, safe description of why a Contentful request failed. */
function failureReason(error: unknown): string {
  if (error && typeof error === 'object') {
    const { status, sys, code, name } = error as {
      status?: unknown
      sys?: { id?: unknown }
      code?: unknown
      name?: unknown
    }
    const parts = [status, sys?.id, code].filter(part => typeof part === 'string' || typeof part === 'number')
    if (parts.length > 0) return parts.join(' ')
    if (typeof name === 'string') return name
  }
  return 'unknown error'
}

/**
 * Runs one Contentful request.
 *
 * - A request that fails throws ContentfulUnavailableError. Pages must not
 *   treat that as "no content": letting it propagate keeps the last good
 *   copy of a page and makes a build fail loudly.
 * - Missing settings throw ContentfulConfigError, unless empty content is
 *   explicitly allowed (CI), in which case `empty` is returned.
 * - "No such entry" is a normal answer and is returned by `operation`.
 */
async function contentfulCall<T>(
  operation: (client: any) => Promise<T>,
  empty: T,
  message: string,
): Promise<T> {
  // Never called in the browser; kept so a stray import cannot throw there.
  if (typeof window !== 'undefined') return empty

  if (!hasContentfulSettings()) {
    if (!isEmptyContentAllowed()) throw new ContentfulConfigError()
    if (!warnedAboutEmptyContent) {
      warnedAboutEmptyContent = true
      console.warn('[contentful] No settings and ALLOW_EMPTY_CONTENT=true: building without content.')
    }
    return empty
  }

  try {
    const client = await getContentfulClient()
    return await operation(client)
  } catch (error) {
    throw new ContentfulUnavailableError(`${message}: ${failureReason(error)}`, error)
  }
}

/**
 * Confirms Contentful answers with the configured settings. Throws
 * ContentfulConfigError or ContentfulUnavailableError.
 */
export async function checkContentful(): Promise<void> {
  if (!hasContentfulSettings()) throw new ContentfulConfigError()
  try {
    const client = await getContentfulClient()
    await client.getEntries({ content_type: 'kaijuBatch', limit: 1, select: ['sys.id'] })
  } catch (error) {
    throw new ContentfulUnavailableError(`Contentful check failed: ${failureReason(error)}`, error)
  }
}

/* ------------------------------------------------------------------ */
/*  Public API - Blog Posts                                          */
/* ------------------------------------------------------------------ */

export async function getBlogPosts(
  limit = 10,
  skip = 0,
): Promise<BlogPost[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'blogpost',
        limit: Math.min(limit, 1000),
        skip,
        include: 3, // Increased to include gallery references
      })
      return sortPostsNewestFirst(res.items.filter(isValidBlogPost))
    },
    [],
    'Error fetching blog posts',
  )
}

export async function getBlogPostBySlug(
  slug: string,
): Promise<BlogPost | null> {
  if (!slug) {
    console.error('Invalid slug for getBlogPostBySlug:', slug)
    return null
  }

  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'blogpost',
        'fields.slug': slug,
        limit: 1,
        include: 3, // Increased to include gallery references
      })
      const entry = res.items[0]
      return isValidBlogPost(entry) ? entry : null
    },
    null,
    `Error fetching blog post with slug: ${slug}`,
  )
}

export async function getImageGalleryById(
  id: string,
): Promise<ImageGallery | null> {
  if (!id) {
    console.error('Invalid id for getImageGalleryById:', id)
    return null
  }

  return contentfulCall(
    async (client) => {
      const entry = await client.getEntry(id, { include: 2 })
      return isValidImageGallery(entry) ? entry : null
    },
    null,
    `Error fetching image gallery with id: ${id}`,
  )
}

export async function getImageGalleries(
  limit = 10,
): Promise<ImageGallery[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'imageGallery',
        limit: Math.min(limit, 1000),
        include: 2,
      })
      return res.items.filter(isValidImageGallery)
    },
    [],
    'Error fetching image galleries',
  )
}

export async function getFeaturedBlogPosts(
  limit = 3,
): Promise<BlogPost[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'blogpost',
        'fields.featured': true,
        limit: Math.min(limit, 100),
        include: 3,
      })
      return sortPostsNewestFirst(res.items.filter(isValidBlogPost))
    },
    [],
    'Error fetching featured posts',
  )
}

export async function getBlogPostsByTag(
  tag: string,
  limit = 10,
): Promise<BlogPost[]> {
  if (!tag) {
    console.error('Invalid tag for getBlogPostsByTag:', tag)
    return []
  }

  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'blogpost',
        'fields.tags[in]': [tag],
        limit: Math.min(limit, 1000),
        include: 3,
      })
      return sortPostsNewestFirst(res.items.filter(isValidBlogPost))
    },
    [],
    `Error fetching posts by tag: ${tag}`,
  )
}

export async function searchBlogPosts(
  query: string,
  limit = 10,
): Promise<BlogPost[]> {
  if (!query.trim()) return []

  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'blogpost',
        query: query.trim(),
        limit: Math.min(limit, 1000),
        include: 3,
      })
      return sortPostsNewestFirst(res.items.filter(isValidBlogPost))
    },
    [],
    `Error searching posts with query: ${query}`,
  )
}

export async function getAllTags(): Promise<string[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'blogpost',
        limit: 1000,
        select: ['fields.tags'],
      })
      const tags = res.items
        .filter((item: any) => item && item.fields && item.fields.tags)
        .flatMap((item: any) => toStringArray(item.fields.tags))
        .filter(Boolean)
        .filter((t: any, idx: number, arr: any[]) => arr.indexOf(t) === idx)
        .sort()
      return tags
    },
    [],
    'Error fetching tags',
  )
}

export async function getBlogPostsCount(): Promise<number> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'blogpost',
        limit: 0,
      })
      return res.total
    },
    0,
    'Error fetching post count',
  )
}

export async function getRecentBlogPosts(
  limit = 50,
): Promise<BlogPost[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'blogpost',
        limit: Math.min(limit, 1000),
        select: [
          'fields.title',
          'fields.slug',
          'fields.excerpt',
          'fields.publishDate',
          'fields.author',
        ],
      })
      return sortPostsNewestFirst(res.items.filter(isValidBlogPost))
    },
    [],
    'Error fetching recent posts',
  )
}

/* ------------------------------------------------------------------ */
/*  Public API - Kaiju Batches                                       */
/* ------------------------------------------------------------------ */

/**
 * Get all Kaiju batches
 */
export async function getAllKaijuBatches(): Promise<KaijuBatch[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'kaijuBatch',
        limit: 1000,
        include: 2,
        order: ['fields.batchId']
      })
      return res.items.filter(isValidKaijuBatch)
    },
    [],
    'Error fetching Kaiju batches',
  )
}

/**
 * Get Kaiju batch by slug
 */
export async function getKaijuBatchBySlug(slug: string): Promise<KaijuBatch | null> {
  if (!slug) {
    console.error('Invalid slug for getKaijuBatchBySlug:', slug)
    return null
  }

  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'kaijuBatch',
        'fields.slug': slug,
        limit: 1,
        include: 2,
      })
      const entry = res.items[0]
      return isValidKaijuBatch(entry) ? entry : null
    },
    null,
    `Error fetching Kaiju batch with slug: ${slug}`,
  )
}

/**
 * Get Kaiju batch by ID
 */
export async function getKaijuBatchById(batchId: string): Promise<KaijuBatch | null> {
  if (!batchId) {
    console.error('Invalid batchId for getKaijuBatchById:', batchId)
    return null
  }

  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'kaijuBatch',
        'fields.batchId': batchId,
        limit: 1,
        include: 2,
      })
      const entry = res.items[0]
      return isValidKaijuBatch(entry) ? entry : null
    },
    null,
    `Error fetching Kaiju batch with ID: ${batchId}`,
  )
}

/**
 * Get Kaiju batches by type
 */
export async function getKaijuBatchesByType(type: 'Plush' | 'Vinyl'): Promise<KaijuBatch[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'kaijuBatch',
        'fields.type': type,
        limit: 1000,
        include: 2,
        order: ['fields.batchId']
      })
      return res.items.filter(isValidKaijuBatch)
    },
    [],
    `Error fetching Kaiju batches by type: ${type}`,
  )
}

/**
 * Get Kaiju batches by rarity
 */
export async function getKaijuBatchesByRarity(rarity: 'Common' | 'Rare' | 'Ultra Rare' | 'Legendary'): Promise<KaijuBatch[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'kaijuBatch',
        'fields.rarity': rarity,
        limit: 1000,
        include: 2,
        order: ['fields.batchId']
      })
      return res.items.filter(isValidKaijuBatch)
    },
    [],
    `Error fetching Kaiju batches by rarity: ${rarity}`,
  )
}

/**
 * Get featured Kaiju batches for homepage/SEO
 */
export async function getFeaturedKaijuBatches(limit = 6): Promise<KaijuBatch[]> {
  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'kaijuBatch',
        'fields.featured': true,
        limit: Math.min(limit, 100),
        include: 2,
        order: ['fields.featuredPriority', 'fields.batchId']
      })
      return res.items.filter(isValidKaijuBatch)
    },
    [],
    'Error fetching featured Kaiju batches',
  )
}

/**
 * Get batches by series for related content
 */
export async function getKaijuBatchesBySeries(seriesName: string): Promise<KaijuBatch[]> {
  if (!seriesName) return []

  return contentfulCall(
    async (client) => {
      const res = await client.getEntries({
        content_type: 'kaijuBatch',
        'fields.seriesName': seriesName,
        'fields.isPartOfSeries': true,
        limit: 1000,
        include: 2,
        order: ['fields.seriesPosition', 'fields.batchId']
      })
      return res.items.filter(isValidKaijuBatch)
    },
    [],
    `Error fetching Kaiju batches by series: ${seriesName}`,
  )
}