// src/content/home.ts
// What the home page says about the mint and the four designs in a mystery
// box. Kept in one file so the page, the hero and the data for search engines
// all describe the same thing.

export interface StepVideo {
  webm?: string
  mp4: string
  poster: string
}

export interface HowItWorksStep {
  title: string
  description: string
  video: StepVideo
  backgroundColor: string
}

// Each step's animation: a transparent WebM where the browser can show one,
// an MP4 otherwise, and a still frame shown until the video loads.
export const howItWorksSteps: HowItWorksStep[] = [
  {
    title: "Connect Wallet",
    description: "Link your wallet to participate in the mystery box mint.",
    video: {
      webm: "/videos/how-connect.webm",
      mp4: "/videos/how-connect.mp4",
      poster: "/videos/how-connect-poster.webp",
    },
    backgroundColor: "bg-kaiju-light-pink",
  },
  {
    title: "Open Mystery Box",
    description: "Mint your box to reveal which of the 4 Kaiju you've found.",
    video: {
      webm: "/videos/how-open.webm",
      mp4: "/videos/how-open.mp4",
      poster: "/videos/how-open-poster.webp",
    },
    backgroundColor: "bg-kaiju-purple-light/20",
  },
  {
    title: "Enter Shipping Info",
    description: "Complete your order with shipping details and receive your NFC-chipped collectible!",
    video: {
      mp4: "/videos/how-ship.mp4",
      poster: "/videos/how-ship-poster.jpg",
    },
    backgroundColor: "bg-kaiju-navy/10",
  },
]

export interface PhysicalCollectible {
  name: string
  type: 'Vinyl' | 'Plush'
  essence: string
  description: string
  nftImage: string
  physicalImage: string
  backgroundColor: string
  url: string
}

// The four designs a mystery box can contain. Descriptions follow each
// design's own Kaijudex page.
export const physicalCollectibles: PhysicalCollectible[] = [
  {
    name: 'Uri',
    type: 'Vinyl',
    essence: 'Glows in the dark',
    description: 'A mysterious ghost-like entity that illuminates the darkness with an ethereal glow.',
    nftImage: '/images/Ghost1.png',
    physicalImage: '/images/Uri_product_shot.png',
    backgroundColor: 'bg-purple-100',
    url: '/kaijudex/uri/'
  },
  {
    name: 'Meme',
    type: 'Vinyl',
    essence: 'Cute, soft and cuddly',
    description: 'A laid-back Kaiju, known to appear when the world takes itself too seriously.',
    nftImage: '/images/Meme-NFT.png',
    physicalImage: '/images/Meme.png',
    backgroundColor: 'bg-blue-100',
    url: '/kaijudex/meme/'
  },
  {
    name: 'Diamond Hands',
    type: 'Vinyl',
    essence: 'For those with hands stronger than steel',
    description: 'Classic design in a cool, iconic colourway.',
    nftImage: '/images/Diamond-Hands-NFT.png',
    physicalImage: '/images/Diamond_hands_product_shot.png',
    backgroundColor: 'bg-gray-100',
    url: '/kaijudex/diamond-hands/'
  },
  {
    name: 'Genesis Plush (Green)',
    type: 'Plush',
    essence: 'Beautifully soft in the iconic design',
    description: 'The iconic Genesis design, in a cute and cuddly plush form.',
    nftImage: '/images/Genesis-NFT.png',
    physicalImage: '/images/Green_genesis_product_shot.png',
    backgroundColor: 'bg-green-100',
    url: '/kaijudex/pretty-fine-plushies/'
  }
]

/** The same four designs, as the mystery box summary needs them. */
export const mysteryDesigns = physicalCollectibles.map(({ type, essence }) => ({ type, essence }))
