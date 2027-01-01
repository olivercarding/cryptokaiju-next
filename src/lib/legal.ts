// src/lib/legal.ts
// Facts the privacy policy and terms are built from. Keep this list in step
// with the code: when the site starts or stops sending data somewhere, change
// it here and update the date.

/** Change these dates whenever the text of the document changes. */
export const PRIVACY_POLICY_UPDATED = '2026-12-30'
export const TERMS_UPDATED = '2026-12-30'

export function formatLegalDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export interface DataRecipient {
  name: string
  /** What we use them for. */
  purpose: string
  /** What they receive. */
  receives: string
  /** Only used after the visitor accepts cookies. */
  needsConsent?: boolean
}

/** Every outside service that receives personal data through this site. */
export const DATA_RECIPIENTS: DataRecipient[] = [
  {
    name: 'Vercel',
    purpose: 'Hosts the website and gives us cookie-free page and speed statistics (Web Analytics, Speed Insights).',
    receives: 'Your IP address, browser and device details, and the pages you request.',
  },
  {
    name: 'Airtable',
    purpose: 'Holds our order records so we can pack and post your Kaiju.',
    receives:
      'The delivery details you enter (name, email, phone, address, any instructions), your wallet address, the payment transaction and the Kaiju being sent.',
  },
  {
    name: 'Delivery companies',
    purpose: 'Carry your parcel to you.',
    receives: 'Your name, delivery address and contact details.',
  },
  {
    name: 'Reown (WalletConnect)',
    purpose: 'Connects your wallet, sends your transactions to Ethereum, and runs the window for adding funds to your wallet.',
    receives:
      'Your wallet address, IP address and the transactions you ask to make, and a record that the connection window was started and that a wallet connected, which Reown uses to count use of its service. If you sign in to a wallet with email or a social account in the connection window, Reown and its wallet provider handle those details and provide the wallet made for that sign-in.',
  },
  {
    name: 'Card payment providers (offered through Meld)',
    purpose: 'Sell you ETH by card if you choose "Add funds" and pay by card. You pick the provider in that window.',
    receives:
      'The card and identity details you give them, in their own window, and the wallet address the ETH is sent to. We never see or store those details.',
  },
  {
    name: 'Ethereum network providers',
    purpose: 'Read Kaiju data from the blockchain and check that a payment arrived.',
    receives: 'Wallet addresses, token numbers and transaction references.',
  },
  {
    name: 'Google Cloud (Firebase)',
    purpose: 'Runs the service that reserves a mystery box before you mint.',
    receives: 'Your IP address and the reservation being made.',
  },
  {
    name: 'OpenSea',
    purpose: 'Supplies marketplace data about Kaiju and the Kaiju held by a wallet.',
    receives: 'The wallet address or token number being looked up. The request is sent from our server, not your browser.',
  },
  {
    name: 'Pinata and public IPFS gateways',
    purpose: 'Serve Kaiju artwork and details.',
    receives: 'The file being requested. The request is sent from our server, not your browser.',
  },
  {
    name: 'Contentful',
    purpose: 'Stores our blog posts and Kaijudex pages.',
    receives: 'No personal data from you. Some images may load from its servers, which then see your IP address.',
  },
  {
    name: 'CoinGecko',
    purpose: 'Gives the ETH price used to work out delivery costs.',
    receives: 'Your IP address when the delivery page, or the mint panel once you have picked a destination, asks for the price.',
  },
  {
    name: 'YouTube, Vimeo and X (Twitter)',
    purpose: 'Play videos and show posts that are embedded in some blog articles.',
    receives: 'Your IP address and browser details when you open an article that has one. They may set their own cookies.',
  },
  {
    name: 'Google (Tag Manager and Analytics)',
    purpose: 'Measures visits to the site.',
    receives: 'A cookie identifier, your IP address, and the pages and actions on this site.',
    needsConsent: true,
  },
  {
    name: 'X (Twitter) advertising',
    purpose: 'Measures how our adverts on X perform.',
    receives: 'A cookie identifier, your IP address and the pages you visit on this site.',
    needsConsent: true,
  },
]

export interface BrowserStorageItem {
  name: string
  purpose: string
  kept: string
  needsConsent?: boolean
}

/** What the site keeps in the visitor's browser. */
export const BROWSER_STORAGE: BrowserStorageItem[] = [
  {
    name: 'Your cookie choice',
    purpose: 'Remembers whether you accepted or rejected cookies.',
    kept: '6 months, then we ask again',
  },
  {
    name: 'Order in progress',
    purpose: 'Remembers a Kaiju you have minted or paid delivery for, so the order is not lost if you close the page.',
    kept: 'Until the order is complete',
  },
  {
    name: 'Delivery destination',
    purpose: 'Remembers the country you picked before minting, so the delivery page starts with it.',
    kept: 'Until you clear your browser data',
  },
  {
    name: 'Wallet connection',
    purpose: 'Keeps your wallet connected between visits (set by this site and by Reown, the wallet service).',
    kept: 'Until you disconnect',
  },
  {
    name: 'Kaiju data',
    purpose: 'Saves Kaiju details you have looked at so pages load faster.',
    kept: 'Until you clear your browser data',
  },
  {
    name: 'Google Analytics cookies (_ga, _ga_*)',
    purpose: 'Tell Google Analytics that two visits came from the same browser.',
    kept: 'Up to 2 years',
    needsConsent: true,
  },
  {
    name: 'X (Twitter) advertising cookies',
    purpose: 'Let X link a visit to an advert that was seen or clicked.',
    kept: 'Decided by X',
    needsConsent: true,
  },
]
