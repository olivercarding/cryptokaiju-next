// src/app/kaijudex/[slug]/page.tsx - ENHANCED WITH CONTENTFUL SEO
import { cache } from 'react'
import { jsonForScript } from '@/lib/safeUrl'
import { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Script from 'next/script'
import KaijuBatchService from '@/lib/services/KaijuBatchService'
import BatchDetailPageClient from '@/components/pages/BatchDetailPageClient'
import { batchProductMeta, generateBatchMetadata, generateBatchStructuredData } from '@/lib/seo'

interface BatchPageProps {
  params: Promise<{
    slug: string
  }>
}

// One read per request, shared by the metadata and the page. A failed read
// throws: an outage must never be answered as "not found" and cached.
const getBatch = cache((slug: string) => KaijuBatchService.getBatchBySlug(slug))

export async function generateMetadata({ params }: BatchPageProps): Promise<Metadata> {
  const { slug } = await params
  const batch = await getBatch(slug)

  if (!batch) {
    return {
      title: 'Batch not found',
      robots: { index: false, follow: true },
      description: 'The requested CryptoKaiju batch could not be found.',
    }
  }

  // Product details for link previews go in the document head through the
  // metadata, never as tags written into the page body.
  const metadata = generateBatchMetadata(batch)
  return { ...metadata, other: { ...metadata.other, ...batchProductMeta(batch) } }
}

export async function generateStaticParams() {
  const batches = await KaijuBatchService.getAllBatches()
  return batches.map((batch) => ({ slug: batch.slug }))
}

export const revalidate = 300 // Revalidate every 5 minutes

export default async function BatchDetailPage({ params }: BatchPageProps) {
  const { slug } = await params
  const batch = await getBatch(slug)

  // Only a batch that really does not exist is a 404.
  if (!batch) {
    notFound()
  }

  // 🆕 Generate structured data for SEO
  const structuredData = generateBatchStructuredData(batch)

  return (
    <>
      {/* 🆕 JSON-LD Structured Data */}
      <Script
        id={`batch-structured-data-${batch.slug}`}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonForScript(structuredData)
        }}
      />

      <BatchDetailPageClient batch={batch} />
    </>
  )
}
