// src/app/kaijudex/page.tsx
import { Metadata } from 'next'
import KaijudexPageClient from '@/components/pages/KaijudexPageClient'
import KaijuBatchService from '@/lib/services/KaijuBatchService'

export const metadata: Metadata = {
  title: 'Kaijudex | CryptoKaiju',
  description: 'Discover all unique CryptoKaiju designs and find out more about your favourite characters. Browse our complete collection of collectible designs.',
  openGraph: {
    title: 'Kaijudex | CryptoKaiju',
    description: 'Discover all unique CryptoKaiju designs and find out more about your favourite characters.',
    type: 'website',
  },
}

export const revalidate = 300 // Revalidate every 5 minutes

export default async function KaijudexPage() {
  // If Contentful cannot be read this throws. The last good copy of the page
  // keeps being served, and a build fails instead of publishing an empty
  // Kaijudex.
  const batches = await KaijuBatchService.getAllBatches()

  return <KaijudexPageClient initialBatches={batches} initialStats={KaijuBatchService.getStats(batches)} />
}
