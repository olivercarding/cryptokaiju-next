import './globals.css'
import { Open_Sans } from 'next/font/google'
import type { Metadata } from 'next'
import { ThirdwebProvider } from 'thirdweb/react'
import { ethereum } from 'thirdweb/chains'
import { thirdwebClient } from '@/lib/thirdweb'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Analytics } from '@vercel/analytics/react'
import Footer from '@/components/layout/Footer'
import { GoogleTagManager } from '@/components/analytics/GoogleTagManager'
import { ConsentProvider } from '@/components/consent/ConsentProvider'
import {
  organizationSchema,
  websiteSchema,
  createJsonLd,
} from '@/lib/structured-data'

const openSans = Open_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-primary',
})

const GTM_ID = 'GTM-PF4KKMF'

export const metadata: Metadata = {
  metadataBase: new URL('https://cryptokaiju.io'),
  title: {
    template: '%s | CryptoKaiju',
    default: 'CryptoKaiju - Physical NFTs & Connected Collectibles',
  },
  description:
    "World's first connected collectibles combining physical toys with NFTs. Each CryptoKaiju features NFC authentication linking your physical collectible to blockchain ownership.",
  keywords: [
    'Physical NFTs',
    'Connected Objects',
    'Connected Collectibles',
    'NFC NFTs',
    'Blockchain Toys',
  ],
  authors: [{ name: 'CryptoKaiju Team' }],
  creator: 'CryptoKaiju',
  publisher: 'Big Monster Ltd',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://cryptokaiju.io/',
    siteName: 'CryptoKaiju',
    title: 'CryptoKaiju - Physical NFTs & Connected Collectibles',
    description:
      "World's first connected collectibles combining physical toys with NFTs.",
    images: [
      {
        url: '/images/og-default.jpg',
        width: 1200,
        height: 630,
        alt: 'CryptoKaiju Connected Collectibles',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@cryptokaijuio',
    creator: '@cryptokaijuio',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  // The icon files live in public/. /favicon.ico and the manifest link are
  // added by Next from src/app/favicon.ico and src/app/manifest.json.
  icons: {
    icon: [
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
      { url: '/android-icon-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-icon-180x180.png', sizes: '180x180', type: 'image/png' }],
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={openSans.variable}>
      <head>
        {/* Structured-data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={createJsonLd(organizationSchema)}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={createJsonLd(websiteSchema)}
        />

        <meta name="msapplication-TileColor" content="#ff005c" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        <meta name="theme-color" content="#ff005c" />

        {/* Preconnects */}
        <link rel="preconnect" href="https://cryptokaiju.mypinata.cloud" />
        <link rel="preconnect" href="https://api.opensea.io" />
      </head>

      <body>
        {/* Thirdweb context uses the shared client so WalletConnect Core starts once */}
        {/* @ts-expect-error thirdweb/react typings do not yet expose a "client" prop */}
        <ThirdwebProvider client={thirdwebClient} activeChain={ethereum}>
          {/* Cookie choice. The tag container loads only after "Accept". */}
          <ConsentProvider>
            {children}
            <Footer />
            <GoogleTagManager gtmId={GTM_ID} />
          </ConsentProvider>

          {/* Vercel's page statistics use no cookies and store nothing on the
              visitor's device, so they are not tied to the cookie choice. They
              are described in the privacy policy. */}
          <SpeedInsights />
          <Analytics />
        </ThirdwebProvider>
      </body>
    </html>
  )
}