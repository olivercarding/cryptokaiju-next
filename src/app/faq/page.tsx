// src/app/faq/page.tsx
import { generatePageMetadata } from '@/lib/seo'
import { createJsonLd } from '@/lib/structured-data'
import { faqSections, faqStructuredData } from '@/content/faq'
import { getMintedCount } from '@/lib/server/collectionFacts'
import { supplyPhrase } from '@/lib/supply'
import FAQPageClient from '@/components/pages/FAQPageClient'

export const metadata = generatePageMetadata('/faq')

// The page quotes how many Kaiju exist, so it is rebuilt every hour.
export const revalidate = 3600

export default async function FAQPage() {
  // One list of questions and answers feeds both the page and the data for
  // search engines.
  const sections = faqSections(supplyPhrase(await getMintedCount()))

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={createJsonLd(faqStructuredData(sections))} />
      <FAQPageClient sections={sections} />
    </>
  )
}
