import { SHIP_TO_KEY } from '@/lib/shipTo'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BROWSER_STORAGE, DATA_RECIPIENTS, PRIVACY_POLICY_UPDATED, TERMS_UPDATED, formatLegalDate } from '@/lib/legal'
import { CLAIMS_STORAGE_KEY } from '@/lib/shippingClaims'
import { CONSENT_STORAGE_KEY } from '@/lib/consent'

const SRC = join(__dirname, '..', '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' || name === 'test' ? [] : sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

const allSource = sourceFiles(SRC).map(path => ({ path, text: readFileSync(path, 'utf8') }))
const named = DATA_RECIPIENTS.map(recipient => recipient.name).join(' | ')

describe('the privacy policy names every service the code sends data to', () => {
  // Host the code talks to → the name the policy must contain.
  const hosts: Array<[string, string]> = [
    ['api.airtable.com', 'Airtable'],
    ['api.coingecko.com', 'CoinGecko'],
    ['api.opensea.io', 'OpenSea'],
    ['googletagmanager.com', 'Google'],
    ['mypinata.cloud', 'Pinata'],
    ['cloudfunctions.net', 'Google Cloud'],
    ['youtube-nocookie.com', 'YouTube'],
    ['player.vimeo.com', 'Vimeo'],
    ['platform.twitter.com', 'X (Twitter)'],
    ['publicnode.com', 'Ethereum network providers'],
    ['contentful', 'Contentful'],
    ['thirdweb', 'thirdweb'],
    ['@vercel/analytics', 'Vercel'],
  ]

  it.each(hosts)('%s is used in the code and covered as %s', (host, name) => {
    expect(allSource.some(file => file.text.includes(host))).toBe(true)
    expect(named).toContain(name)
  })

  it('names the card providers of the "Add funds" window, and no payment processor the site does not use', () => {
    // Buying ETH by card is offered through thirdweb's purchase window; its
    // documentation lists these three providers.
    expect(allSource.some(file => /<BuyWidget\b/.test(file.text))).toBe(true)
    for (const provider of ['Coinbase', 'Stripe', 'Transak']) expect(named).toContain(provider)

    const legalPages = allSource.filter(file => /app\/(privacy|terms)\/page\.tsx$/.test(file.path))
    expect(legalPages).toHaveLength(2)
    for (const page of legalPages) {
      expect(page.text).not.toMatch(/PayPal/)
      // The site itself still takes no card payment.
      expect(page.text).not.toMatch(/we accept (credit|debit) cards/i)
    }
  })

  it('marks only the cookie-based services as needing consent', () => {
    expect(DATA_RECIPIENTS.filter(r => r.needsConsent).map(r => r.name)).toEqual([
      'Google (Tag Manager and Analytics)',
      'X (Twitter) advertising',
    ])
  })
})

describe('browser storage', () => {
  it('lists an entry for everything the site itself stores', () => {
    // Each storage key in the code must have a row in the policy table.
    const keys: Array<[string, string]> = [
      [CONSENT_STORAGE_KEY, 'Your cookie choice'],
      [CLAIMS_STORAGE_KEY, 'Order in progress'],
      ['kaiju_simple_cache', 'Kaiju data'],
      [SHIP_TO_KEY, 'Delivery destination'],
    ]
    for (const [key, row] of keys) {
      expect(allSource.some(file => file.text.includes(key))).toBe(true)
      expect(BROWSER_STORAGE.map(item => item.name)).toContain(row)
    }
  })

  it('has no other storage keys in the code', () => {
    const uses = allSource
      .filter(file => /localStorage|sessionStorage|document\.cookie/.test(file.text))
      .map(file => file.path.replace(SRC, 'src'))
      .sort()
    expect(uses).toEqual([
      'src/components/consent/ConsentProvider.tsx',
      'src/lib/consent.ts',
      'src/lib/services/BlockchainCryptoKaijuService.ts',
      'src/lib/shippingClaims.ts',
    ])
  })
})

describe('tracking is tied to consent', () => {
  it('requests the tag container from one place only, behind the consent check', () => {
    const loaders = allSource.filter(file => file.text.includes('googletagmanager.com'))
    expect(loaders.map(file => file.path.replace(SRC, 'src'))).toEqual(['src/components/analytics/GoogleTagManager.tsx'])
    expect(loaders[0].text).toContain("if (choice !== 'granted'")
  })

  it('has no tracking pixel or preconnect in the page shell', () => {
    const layout = allSource.find(file => file.path.endsWith('app/layout.tsx'))
    expect(layout?.text).not.toMatch(/google-analytics|googletagmanager|noscript|fonts\.googleapis/)
  })
})

describe('dates', () => {
  it('are real dates and are written out in full', () => {
    for (const date of [PRIVACY_POLICY_UPDATED, TERMS_UPDATED]) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(Number.isNaN(Date.parse(date))).toBe(false)
    }
    expect(formatLegalDate('2026-12-30')).toBe('30 December 2026')
    expect(formatLegalDate('2027-01-01')).toBe('1 January 2027')
  })
})
