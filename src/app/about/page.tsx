// src/app/about/page.tsx
import { generatePageMetadata } from '@/lib/seo'
import { getMintedCount } from '@/lib/server/collectionFacts'
import { supplyBadge } from '@/lib/supply'
import KaijuBatchService from '@/lib/services/KaijuBatchService'
import AboutPageClient from '@/components/pages/AboutPageClient'

export const metadata = generatePageMetadata('/about')

// The page quotes figures read from the blockchain and the Kaijudex, so it is
// rebuilt every hour.
export const revalidate = 3600

/** How many designs the Kaijudex lists. null if it cannot be read. */
async function getDesignCount(): Promise<number | null> {
  try {
    const count = (await KaijuBatchService.getAllBatches()).length
    return count > 0 ? count : null
  } catch {
    return null
  }
}

// The organisation details for search engines are already on every page,
// from the site layout, so they are not repeated here.
export default async function AboutPage() {
  const [minted, designs] = await Promise.all([getMintedCount(), getDesignCount()])
  return <AboutPageClient mintedBadge={supplyBadge(minted)} designCount={designs} />
}
