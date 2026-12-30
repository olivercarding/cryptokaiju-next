// src/lib/services/KaijuBatchService.ts
import {
  getAllKaijuBatches,
  getKaijuBatchBySlug,
  convertContentfulBatchToLocal,
  type LocalKaijuBatch,
} from '@/lib/contentful'
import type { Document } from '@contentful/rich-text-types'

// Helper function to extract plain text from rich text or string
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

class KaijuBatchService {
  /**
   * Every batch in the Kaijudex.
   *
   * Throws if Contentful cannot be read. Callers let that propagate: the
   * last good copy of the page is kept, and a build fails instead of
   * publishing an empty Kaijudex. Nothing is cached here; pages are cached
   * by their own `revalidate` setting.
   */
  async getAllBatches(): Promise<LocalKaijuBatch[]> {
    const entries = await getAllKaijuBatches()
    const batches: LocalKaijuBatch[] = []

    for (const entry of entries) {
      try {
        batches.push(convertContentfulBatchToLocal(entry))
      } catch (error) {
        // One unreadable entry should not take the whole Kaijudex down.
        console.error(
          `[kaijudex] Skipping batch ${entry.sys.id}: ${error instanceof Error ? error.message : 'could not be read'}`
        )
      }
    }

    if (entries.length > 0 && batches.length === 0) {
      throw new Error('None of the Kaiju batches from Contentful could be read')
    }
    return batches
  }

  /**
   * One batch by its slug, or undefined when no such batch exists. Throws
   * if Contentful cannot be read, so an outage is never shown as "not found".
   */
  async getBatchBySlug(slug: string): Promise<LocalKaijuBatch | undefined> {
    const entry = await getKaijuBatchBySlug(slug)
    return entry ? convertContentfulBatchToLocal(entry) : undefined
  }

  /**
   * Headline counts for a list of batches.
   */
  getStats(batches: LocalKaijuBatch[]): {
    totalBatches: number
    plushCount: number
    vinylCount: number
    legendaryCount: number
  } {
    return {
      totalBatches: batches.length,
      plushCount: batches.filter(b => b.type === 'Plush').length,
      vinylCount: batches.filter(b => b.type === 'Vinyl').length,
      legendaryCount: batches.filter(b => b.rarity === 'Legendary').length,
    }
  }

  /**
   * Get the primary image for a batch
   */
  getBatchPrimaryImage(batch: LocalKaijuBatch): string {
    return batch.images?.physical?.[0] || '/images/placeholder-kaiju.png'
  }

  /**
   * Get the NFT image for a batch - UPDATED for multiple NFT support
   * @param batch - The batch to get NFT image for
   * @returns The first NFT image URL or undefined if none exists
   */
  getBatchNFTImage(batch: LocalKaijuBatch): string | undefined {
    if (!batch.images?.nft) return undefined
    
    // Handle both single and multiple NFT images
    if (Array.isArray(batch.images.nft)) {
      // If it's an array, return the first NFT image
      return batch.images.nft[0] || undefined
    } else {
      // If it's a single string, return it
      return batch.images.nft
    }
  }

  /**
   * Get all NFT images for a batch - NEW method for multiple NFT support
   * @param batch - The batch to get NFT images for
   * @returns Array of NFT image URLs
   */
  getBatchAllNFTImages(batch: LocalKaijuBatch): string[] {
    if (!batch.images?.nft) return []
    
    // Handle both single and multiple NFT images
    if (Array.isArray(batch.images.nft)) {
      return batch.images.nft.filter(Boolean) // Filter out empty strings
    } else {
      return batch.images.nft ? [batch.images.nft] : []
    }
  }

  /**
   * Convert batch name to slug (for backward compatibility)
   */
  batchNameToSlug(batchName: string): string {
    if (!batchName) return ''
    
    return batchName
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
  }


  /**
   * Get the best SEO title for a batch (custom or generated)
   */
  getBatchSEOTitle(batch: LocalKaijuBatch): string {
    return batch.seo?.title || `${batch.name} - ${batch.type} Collectible | CryptoKaiju`
  }

  /**
   * Get the best SEO description for a batch (custom or generated) - with rich text support
   */
  getBatchSEODescription(batch: LocalKaijuBatch): string {
    return batch.seo?.description || 
      `Discover ${batch.name}, a ${batch.rarity.toLowerCase()} ${batch.type.toLowerCase()} collectible. ${batch.essence}. ${extractPlainText(batch.characterDescription).substring(0, 100)}...`
  }

  /**
   * Get all SEO keywords for a batch (custom + generated)
   */
  getBatchSEOKeywords(batch: LocalKaijuBatch): string[] {
    const customKeywords = batch.seo?.keywords || []
    const generatedKeywords = [
      'Physical NFT',
      'Connected Collectible', 
      'NFC Authentication',
      batch.name,
      batch.type,
      batch.rarity,
      'CryptoKaiju'
    ]
    
    // Combine and deduplicate
    return [...new Set([...customKeywords, ...generatedKeywords])]
  }

  /**
   * Get the best Open Graph image for a batch
   */
  getBatchOGImage(batch: LocalKaijuBatch): string {
    return batch.seo?.openGraph?.image ||
      batch.images.physical[0] ||
      (typeof batch.images.nft === 'string' ? batch.images.nft : batch.images.nft?.[0]) ||
      '/images/og-default.jpg'
  }

  /**
   * Get batch marketing summary for social sharing
   */
  getBatchMarketingSummary(batch: LocalKaijuBatch): {
    tagline?: string
    collectorsNote?: string
    isHighValue: boolean
    hasSpecialFeatures: boolean
  } {
    return {
      tagline: batch.marketing?.tagline,
      collectorsNote: extractPlainText(batch.marketing?.collectorsNote || ''),
      isHighValue: batch.rarity === 'Legendary' || batch.rarity === 'Ultra Rare',
      hasSpecialFeatures: (batch.features?.length || 0) > 0
    }
  }
}

export default new KaijuBatchService()
export { type LocalKaijuBatch as KaijuBatch }