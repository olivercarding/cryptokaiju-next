// src/app/kaiju/[tokenId]/page.tsx
// One page per Kaiju token. The token is read from the chain and IPFS on the
// server, so the HTML carries its real name, artwork and traits. A token that
// does not exist is a 404; an outage is an error, never a "not found".
import { cache } from 'react'
import type { Metadata } from 'next'
import { unstable_cache } from 'next/cache'
import { notFound } from 'next/navigation'
import { createJsonLd } from '@/lib/structured-data'
import KaijuDetailsPageClient from '@/components/pages/KaijuDetailsPageClient'
import { ipfsPathOf, isValidTokenId, lookupKaijuToken, traitsOf, type KaijuToken } from '@/lib/server/kaijuTokens'
import type { KaijuNFT } from '@/lib/services/BlockchainCryptoKaijuService'

interface KaijuDetailsPageProps {
  params: Promise<{
    tokenId: string
  }>
}

const SITE_URL = 'https://cryptokaiju.io'

// Pages are built the first time they are asked for, then kept and refreshed
// in the background every 15 minutes (ownership changes, and new tokens are
// minted).
const REFRESH_SECONDS = 900
export const revalidate = 900
export function generateStaticParams() {
  return []
}

// Only a completed lookup is remembered. A failed one throws, so an outage
// or a rate limit is never stored as the answer.
const lookupCached = unstable_cache(
  (tokenId: string) => lookupKaijuToken(tokenId, fetch, 'managed'),
  ['kaiju-token-v1'],
  { revalidate: REFRESH_SECONDS }
)

// One lookup per request, shared by the metadata and the page.
const getToken = cache((tokenId: string) => lookupCached(tokenId))

const displayName = (token: KaijuToken) => token.metadata?.name || `CryptoKaiju #${token.tokenId}`

function summary(token: KaijuToken): string {
  const description = token.metadata?.description.replace(/\s+/g, ' ').trim()
  if (description) return description.length > 200 ? `${description.slice(0, 197).trimEnd()}...` : description
  return `CryptoKaiju #${token.tokenId}, an NFT linked to a physical collectible on the Ethereum blockchain.`
}

/** The token's artwork, served through this site. */
function imagePath(token: KaijuToken): string | null {
  const path = token.metadata?.image ? ipfsPathOf(token.metadata.image) : null
  // Trailing slash: the site redirects paths without one.
  return path ? `/api/ipfs/${path}/` : null
}

const NOT_FOUND_METADATA: Metadata = { title: 'Kaiju not found', robots: { index: false } }

export async function generateMetadata({ params }: KaijuDetailsPageProps): Promise<Metadata> {
  const { tokenId } = await params
  // The page itself answers 404 or reports an outage; here we only avoid
  // describing a token we could not read.
  if (!isValidTokenId(tokenId)) return NOT_FOUND_METADATA

  let token: KaijuToken
  try {
    const result = await getToken(tokenId)
    if (result.status === 'not_found') return NOT_FOUND_METADATA
    token = result.token
  } catch {
    return { title: `Kaiju #${tokenId}`, robots: { index: false } }
  }

  const name = displayName(token)
  // The site layout appends " | CryptoKaiju".
  const title = token.metadata?.name ? `${name} (#${token.tokenId})` : `Kaiju #${token.tokenId}`
  const description = summary(token)
  const image = imagePath(token)
  const canonical = `/kaiju/${token.tokenId}/`

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      type: 'article',
      url: canonical,
      ...(image ? { images: [{ url: image, alt: name }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
    other: {
      'ethereum:contract': '0x102c527714ab7e652630cac7a30abb482b041fd0',
      'ethereum:token_id': token.tokenId,
    },
  }
}

// Only facts read from the token itself go into the structured data.
function tokenStructuredData(token: KaijuToken) {
  const url = `${SITE_URL}/kaiju/${token.tokenId}/`
  const image = imagePath(token)
  const traits = traitsOf(token.metadata).filter(trait => !['dob', 'nfc'].includes(trait.trait_type.toLowerCase()))
  return {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    // Its own id, so it is not taken for the web page it is shown on.
    '@id': `${url}#kaiju`,
    name: displayName(token),
    description: summary(token),
    url,
    ...(image ? { image: `${SITE_URL}${image}` } : {}),
    creator: { '@type': 'Organization', name: 'CryptoKaiju', url: SITE_URL },
    identifier: { '@type': 'PropertyValue', name: 'Ethereum Token ID', value: token.tokenId },
    isPartOf: { '@type': 'CreativeWorkSeries', name: 'CryptoKaiju Collection', url: `${SITE_URL}/kaijudex/` },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    ...(traits.length
      ? {
          additionalProperty: traits.map(trait => ({
            '@type': 'PropertyValue',
            name: trait.trait_type,
            value: trait.value,
          })),
        }
      : {}),
  }
}

function breadcrumbStructuredData(token: KaijuToken) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Kaijudex', item: `${SITE_URL}/kaijudex/` },
      { '@type': 'ListItem', position: 3, name: displayName(token), item: `${SITE_URL}/kaiju/${token.tokenId}/` },
    ],
  }
}

/** The shape the client component already works with. */
function toClientKaiju(token: KaijuToken): KaijuNFT {
  return {
    tokenId: token.tokenId,
    nfcId: token.nfcId || undefined,
    owner: token.owner,
    tokenURI: token.tokenURI,
    birthDate: token.birthDate || undefined,
    batch: token.batch,
    ipfsData: token.metadata
      ? {
          name: token.metadata.name,
          description: token.metadata.description,
          image: token.metadata.image,
          attributes: token.metadata.attributes as { [key: string]: any },
        }
      : undefined,
  }
}

export default async function KaijuDetailsPage({ params }: KaijuDetailsPageProps) {
  const { tokenId } = await params
  if (!isValidTokenId(tokenId)) notFound()

  // Throws when the chain cannot be read: error.tsx is shown, nothing is
  // cached, and a page built earlier keeps being served.
  const result = await getToken(tokenId)
  if (result.status === 'not_found') notFound()
  const { token } = result

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={createJsonLd(tokenStructuredData(token))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={createJsonLd(breadcrumbStructuredData(token))} />
      <KaijuDetailsPageClient tokenId={token.tokenId} initialKaiju={toClientKaiju(token)} />
    </>
  )
}
