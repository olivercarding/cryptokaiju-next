// src/app/kaijudex/page.tsx
import { Metadata } from 'next'
import KaijudexPageClient from '@/components/pages/KaijudexPageClient'
import KaijuBatchService from '@/lib/services/KaijuBatchService'

export const metadata: Metadata = {
  // The site layout adds " | CryptoKaiju".
  title: 'Kaijudex',
  alternates: { canonical: '/kaijudex/' },
  description: 'Discover all unique CryptoKaiju designs and find out more about your favourite characters. Browse our complete collection of collectible designs.',
  openGraph: {
    title: 'Kaijudex | CryptoKaiju',
    description: 'Discover all unique CryptoKaiju designs and find out more about your favourite characters.',
    type: 'website',
    url: '/kaijudex/',
    images: [{ url: '/images/og-default.jpg', width: 1200, height: 630, alt: 'CryptoKaiju' }],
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
