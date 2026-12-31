// src/lib/structured-data.ts
import { jsonForScript } from '@/lib/safeUrl'
import { howItWorksSteps } from '@/content/home'
import { CONTACT_EMAIL, DISCORD_URL, FOUNDED_YEAR, INSTAGRAM_URL, OPENSEA_COLLECTION_URL, X_URL } from '@/content/site'

interface JsonLdSchema {
  '@context': string
  '@type': string
  [key: string]: any
}

// Helper function to create JSON-LD script content
export function createJsonLd(schema: object): { __html: string } {
  // Escaped so that text from the CMS or token metadata cannot end the
  // script element it is placed in.
  return {
    __html: jsonForScript(schema)
  }
}

// Organization Schema for CryptoKaiju
export const organizationSchema: JsonLdSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'CryptoKaiju',
  alternateName: 'Big Monster Ltd',
  url: 'https://cryptokaiju.io',
  logo: 'https://cryptokaiju.io/images/cryptokaiju-logo.png',
  description: 'World\'s first connected collectibles combining physical toys with NFTs. Each CryptoKaiju features NFC authentication linking your physical collectible to blockchain ownership.',
  foundingDate: String(FOUNDED_YEAR),
  founder: {
    '@type': 'Person',
    name: 'Oliver Carding'
  },
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer service',
    email: CONTACT_EMAIL
  },
  sameAs: [X_URL, INSTAGRAM_URL, DISCORD_URL, OPENSEA_COLLECTION_URL],
  keywords: [
    'Physical NFTs',
    'Connected Collectibles', 
    'NFC NFTs',
    'Blockchain Toys',
    'Connected Objects'
  ]
}

// Website Schema
export const websiteSchema: JsonLdSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'CryptoKaiju',
  url: 'https://cryptokaiju.io',
  description: 'World\'s first connected collectibles combining physical toys with NFTs.',
  publisher: {
    '@type': 'Organization',
    name: 'CryptoKaiju'
  },
  potentialAction: {
    '@type': 'SearchAction',
    target: {
      '@type': 'EntryPoint',
      urlTemplate: 'https://cryptokaiju.io/nft/?q={search_term_string}'
    },
    'query-input': 'required name=search_term_string'
  }
}

// Blog Schema for the blog listing page
export const blogSchema: JsonLdSchema = {
  '@context': 'https://schema.org',
  '@type': 'Blog',
  name: 'CryptoKaiju Blog',
  description: 'Latest news, insights, and stories from the CryptoKaiju universe. Discover the intersection of digital collectibles and physical toys.',
  url: 'https://cryptokaiju.io/blog/',
  publisher: {
    '@type': 'Organization',
    name: 'CryptoKaiju',
    logo: {
      '@type': 'ImageObject',
      url: 'https://cryptokaiju.io/images/cryptokaiju-logo.png'
    }
  },
  author: {
    '@type': 'Organization',
    name: 'CryptoKaiju'
  },
  inLanguage: 'en-US',
  keywords: [
    'CryptoKaiju',
    'Connected Collectibles',
    'Physical NFTs',
    'Blockchain News',
    'NFT Innovation'
  ]
}

// Collection Schema for NFT Collection
export const collectionSchema: JsonLdSchema = {
  '@context': 'https://schema.org',
  '@type': 'CreativeWork',
  name: 'CryptoKaiju NFT Collection',
  description: 'Unique connected collectibles combining physical toys with blockchain NFTs. Each features NFC authentication.',
  creator: {
    '@type': 'Organization',
    name: 'CryptoKaiju'
  },
  dateCreated: String(FOUNDED_YEAR),
  genre: ['Digital Art', 'Collectibles', 'NFT', 'Physical NFTs'],
  keywords: [
    'Physical NFTs',
    'Connected Collectibles',
    'NFC Authentication',
    'Blockchain Toys',
    'Ethereum NFTs'
  ],
  // No item count here: the number of Kaiju changes with every mint, and the
  // live figure is on the page itself.
}

// How-To data for the minting process, built from the same three steps the
// home page shows, with the still frame of each step's animation. It says
// nothing the page does not say.
export const howToSchema: JsonLdSchema = {
  '@context': 'https://schema.org',
  '@type': 'HowTo',
  name: 'How to mint a CryptoKaiju mystery box',
  description: 'The steps to mint a CryptoKaiju mystery box and receive the physical collectible.',
  step: howItWorksSteps.map((step, index) => ({
    '@type': 'HowToStep',
    position: index + 1,
    name: step.title,
    text: step.description,
    image: `https://cryptokaiju.io${step.video.poster}`,
  })),
}
