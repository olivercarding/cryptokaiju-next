// Guards for two kinds of mistake:
//  - a page that the server and the browser would draw differently (random
//    values, the visitor's time zone, duplicated headings), and
//  - facts that are written in more than one place, or made up.
import { describe, expect, it, vi } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { makeParticles } from '@/lib/particles'
import { roundedSupply, supplyBadge, supplyPhrase } from '@/lib/supply'
import { faqSections, faqStructuredData } from '@/content/faq'
import { howItWorksSteps, mysteryDesigns, physicalCollectibles } from '@/content/home'
import { DISCORD_URL } from '@/content/site'
import { collectionSchema, howToSchema, organizationSchema } from '@/lib/structured-data'
import { batchPrice, batchProductMeta, generateBatchStructuredData, isIsoCurrency } from '@/lib/seo'
import type { LocalKaijuBatch } from '@/lib/contentful'
import { encodeAggregate3Answer, uint } from './multicallAnswer'

vi.mock('next/cache', () => ({
  // Passed straight through: the real one needs a running Next.js server.
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
}))

const ROOT = path.resolve(__dirname, '../../..')
const SRC = path.join(ROOT, 'src')

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

const source = walk(SRC)
  .filter(file => /\.(ts|tsx)$/.test(file) && !file.includes('__tests__'))
  .map(file => ({ path: path.relative(ROOT, file), text: readFileSync(file, 'utf8') }))
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8')
const filesWith = (pattern: RegExp) => source.filter(file => pattern.test(file.text)).map(file => file.path)

describe('nothing random or local is worked out while a page is drawn', () => {
  it('Math.random is only used by the particle helper', () => {
    expect(filesWith(/Math\.random/)).toEqual(['src/lib/particles.ts'])
  })

  it('the particle helper is only called from an effect, never during render', () => {
    for (const file of source.filter(item => /makeParticles\(/.test(item.text) && item.path !== 'src/lib/particles.ts')) {
      const calls = [...file.text.matchAll(/makeParticles\(/g)]
      for (const call of calls) {
        const before = file.text.slice(Math.max(0, call.index! - 200), call.index!)
        expect(before, file.path).toMatch(/useEffect\(\(\) => \{[^}]*$/)
      }
    }
  })

  it('makes the number of particles asked for, inside the box', () => {
    let seed = 0
    const dots = makeParticles(20, () => (seed = (seed + 0.37) % 1))
    expect(dots).toHaveLength(20)
    for (const dot of dots) {
      expect(parseFloat(dot.left)).toBeGreaterThanOrEqual(0)
      expect(parseFloat(dot.left)).toBeLessThanOrEqual(100)
      expect(parseFloat(dot.top)).toBeLessThanOrEqual(100)
      expect(dot.duration).toBeGreaterThanOrEqual(2)
      expect(dot.duration).toBeLessThanOrEqual(5)
      expect(dot.delay).toBeLessThanOrEqual(2)
    }
    expect(makeParticles(0)).toEqual([])
    expect(makeParticles(-3)).toEqual([])
  })

  it('the page header background exists once, as a shared component', () => {
    expect(filesWith(/circle_at_20%_50%/)).toEqual(['src/components/shared/HeroBackdrop.tsx'])
  })

  it('every printed date names its time zone, so the server and the browser agree', () => {
    for (const file of source) {
      for (const match of file.text.matchAll(/toLocale(?:Date)?String\(\s*'en-(?:US|GB)',\s*\{[^}]*\}/g)) {
        expect(match[0], file.path).toMatch(/timeZone: 'UTC'/)
      }
      // A day, month or year read in the visitor's own time zone.
      expect(file.text, file.path).not.toMatch(/\.get(?:Date|Month)\(\)/)
    }
  })

  it('the footer year cannot break the page when a saved copy is served in a new year', () => {
    const footer = read('src/components/layout/Footer.tsx')
    expect(footer).toMatch(/suppressHydrationWarning/)
    expect(footer).not.toMatch(/const currentYear = new Date\(\)/)
  })

  it('timers are cleared when their component goes away', () => {
    const box = read('src/components/shared/MysteryBox.tsx')
    expect(box.match(/setTimeout\(/g)?.length).toBe(box.match(/clearTimeout\(/g)?.length)
    expect(box.match(/setInterval\(/g)?.length).toBe(box.match(/clearInterval\(/g)?.length)
  })
})

describe('one main heading per page', () => {
  it('the home hero has one title and one mystery box', () => {
    const hero = read('src/components/home/HeroSection.tsx')
    expect(hero.match(/<h1[\s>]/g)).toHaveLength(1)
    expect(hero.match(/<MysteryBox[\s>]/g)).toHaveLength(1)
  })

  it('a "Heading 1" typed in the CMS is not a second main heading', () => {
    for (const file of ['src/components/pages/BatchDetailPageClient.tsx', 'src/components/blog/EnhancedRichTextRenderer.tsx']) {
      const text = read(file)
      const start = text.indexOf('[BLOCKS.HEADING_1]')
      expect(start, file).toBeGreaterThan(-1)
      expect(text.slice(start, text.indexOf('[BLOCKS.HEADING_2]', start)), file).not.toMatch(/<h1[\s>]/)
    }
  })
})

describe('trait cards', () => {
  it('print no rarity figure, because none is calculated', () => {
    const page = read('src/components/pages/KaijuDetailsPageClient.tsx')
    expect(page).not.toMatch(/rarity: 0/)
    expect(page).not.toMatch(/% have this trait/)
  })
})

describe('the number of Kaiju', () => {
  it('is rounded down to the hundred', () => {
    expect(roundedSupply(1670)).toBe(1600)
    expect(roundedSupply(1700)).toBe(1700)
    expect(roundedSupply(42)).toBe(42)
    expect(supplyPhrase(1670)).toBe('more than 1,600')
    expect(supplyBadge(1670)).toBe('1,600+')
    expect(supplyPhrase(12345)).toBe('more than 12,300')
  })

  it('is left out when it is not known', () => {
    for (const unknown of [null, undefined, 0, -5, Number.NaN]) {
      expect(supplyPhrase(unknown)).toBeNull()
      expect(supplyBadge(unknown)).toBeNull()
    }
  })

  it('is not written into any page, answer or search-engine data', () => {
    const figure = /\b(?:1,?[2-9]00|2,?[0-9]00)\+?\s*(?:Kaiju|Toys|pieces|NFTs)|numberOfItems|approximately [0-9]/i
    expect(filesWith(figure)).toEqual([])
    expect(JSON.stringify(collectionSchema)).not.toMatch(/numberOfItems|[0-9]{4}\+/)
  })

  it('is read from the token contract', async () => {
    const { readMintedCount } = await import('@/lib/server/collectionFacts')
    const answering = (async () =>
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: encodeAggregate3Answer([uint(1670)]) }))) as typeof fetch
    await expect(readMintedCount(answering)).resolves.toBe(1670)

    const failing = (async () => new Response('busy', { status: 429 })) as typeof fetch
    await expect(readMintedCount(failing)).rejects.toThrow()

    const empty = (async () =>
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: encodeAggregate3Answer([uint(0)]) }))) as typeof fetch
    await expect(readMintedCount(empty)).rejects.toThrow()
  })

  it('becomes "unknown", not a fallback figure, when the chain cannot be read', async () => {
    const { getMintedCount } = await import('@/lib/server/collectionFacts')
    const realFetch = globalThis.fetch
    globalThis.fetch = (async () => {
      throw new Error('offline')
    }) as typeof fetch
    try {
      await expect(getMintedCount()).resolves.toBeNull()
    } finally {
      globalThis.fetch = realFetch
    }
  })
})

describe('FAQ', () => {
  const withFigure = faqSections('more than 1,600')
  const withoutFigure = faqSections(null)
  const items = withFigure.flatMap(section => section.items)

  it('has every question once', () => {
    expect(items.length).toBeGreaterThanOrEqual(19)
    expect(new Set(items.map(item => item.question)).size).toBe(items.length)
  })

  it('quotes the figure it is given, and no other', () => {
    const text = JSON.stringify(withFigure)
    expect(text.match(/more than 1,600 Kaiju have been minted/g)).toHaveLength(2)
    expect(text).not.toMatch(/1,400|1,700|approximately/)
  })

  it('gives no figure when none is known', () => {
    const text = JSON.stringify(withoutFigure)
    expect(text).not.toMatch(/[0-9],[0-9]{3} Kaiju|approximately/)
    expect(text).not.toMatch(/null|undefined/)
    expect(withoutFigure.flatMap(section => section.items)).toHaveLength(items.length)
  })

  it('uses only the HTML that search engines accept in an answer', () => {
    for (const item of [...items, ...withoutFigure.flatMap(section => section.items)]) {
      const tags = [...item.answer.matchAll(/<\/?([a-z0-9]+)((?:\s[^>]*)?)>/g)]
      for (const [, name, attributes] of tags) {
        expect(['p', 'ul', 'li', 'strong', 'em', 'a', 'div'], item.question).toContain(name)
        if (name === 'a' && attributes) expect(attributes, item.question).toMatch(/^ href="(https:\/\/|mailto:)[^"]+"$/)
        else expect(attributes, item.question).toBe('')
      }
      // Balanced, and nothing that looks like a tag was missed.
      expect(item.answer.replace(/<\/?[a-z0-9]+(?:\s[^>]*)?>/g, ''), item.question).not.toMatch(/[<>]/)
      for (const name of ['p', 'ul', 'li', 'strong', 'em', 'a', 'div']) {
        const open = item.answer.match(new RegExp(`<${name}[\\s>]`, 'g'))?.length ?? 0
        const close = item.answer.match(new RegExp(`</${name}>`, 'g'))?.length ?? 0
        expect(open, `${item.question} <${name}>`).toBe(close)
      }
    }
  })

  it('gives search engines exactly the questions and answers on the page', () => {
    const data = faqStructuredData(withFigure)
    expect(data['@type']).toBe('FAQPage')
    expect(data.mainEntity).toHaveLength(items.length)
    data.mainEntity.forEach((entry, index) => {
      expect(entry.name).toBe(items[index].question)
      expect(entry.acceptedAnswer.text).toBe(items[index].answer)
    })
  })

  it('the page and its data are built from the one list', () => {
    const page = read('src/app/faq/page.tsx')
    expect(page).toMatch(/faqStructuredData\(sections\)/)
    expect(page).toMatch(/<FAQPageClient sections=\{sections\}/)
    expect(page).not.toMatch(/acceptedAnswer|howToSchema/)
    expect(read('src/components/pages/FAQPageClient.tsx')).not.toMatch(/question:/)
  })

  it('does not point at a contact page that does not exist', () => {
    expect(JSON.stringify(withFigure)).not.toMatch(/Contact us Page/i)
    expect(existsSync(path.join(SRC, 'app/contact'))).toBe(false)
  })
})

describe('facts written once', () => {
  it('the site has one Discord invitation', () => {
    const invites = new Set(source.flatMap(file => [...file.text.matchAll(/discord\.gg\/([A-Za-z0-9]+)/g)].map(match => match[1])))
    expect([...invites]).toEqual([DISCORD_URL.split('/').pop()])
  })

  it('the organisation details are published once, from the site layout', () => {
    expect(filesWith(/createJsonLd\(organizationSchema\)/)).toEqual(['src/app/layout.tsx'])
    expect(organizationSchema.sameAs).toContain(DISCORD_URL)
  })

  it('the About page shows no figure that is typed into the page', () => {
    const about = read('src/components/pages/AboutPageClient.tsx')
    expect(about).not.toMatch(/Toys Delivered|Delivery Record|Years Strong|30\+|100%|1,600/)
  })

  it('no placeholder text is left on the home page', () => {
    const home = read('src/content/home.ts') + read('src/components/pages/HomePageClient.tsx') + read('src/components/home/HeroSection.tsx')
    expect(home).not.toMatch(/Ancient water spirit|Water manipulation|Fire breathing|Eternal rebirth/)
  })

  it('the mystery box summary lists the same four designs as the cards', () => {
    expect(mysteryDesigns).toEqual(physicalCollectibles.map(({ type, essence }) => ({ type, essence })))
    expect(physicalCollectibles).toHaveLength(4)
  })
})

describe('how-to data for search engines', () => {
  const steps = howToSchema.step as Array<{ name: string; text: string; image: string; position: number }>

  it('is the steps the home page shows', () => {
    expect(steps.map(step => [step.name, step.text])).toEqual(howItWorksSteps.map(step => [step.title, step.description]))
    expect(steps.map(step => step.position)).toEqual([1, 2, 3])
  })

  it('points only at pictures that exist', () => {
    const images = JSON.stringify(howToSchema).match(/https:\/\/cryptokaiju\.io\/[^"]+/g) ?? []
    expect(images.length).toBe(steps.length)
    for (const image of images) {
      expect(existsSync(path.join(ROOT, 'public', new URL(image).pathname)), image).toBe(true)
    }
  })

  it('claims nothing the page does not say', () => {
    expect(JSON.stringify(howToSchema)).not.toMatch(/totalTime|MetaMask|"tool"|"supply"/)
  })
})

describe('structured data is in the HTML the server sends', () => {
  it('no JSON-LD is added by a script loader', () => {
    for (const file of source.filter(item => /application\/ld\+json/.test(item.text))) {
      expect(file.text, file.path).not.toMatch(/<Script[\s>][^>]*application\/ld\+json|<Script\s[^>]*\n[^>]*application\/ld\+json/)
      expect(file.text, file.path).toMatch(/<script[\s\n][^>]*type="application\/ld\+json"/)
    }
    expect(read('src/app/kaijudex/[slug]/page.tsx')).not.toMatch(/next\/script/)
  })
})

describe('batch data for search engines and link previews', () => {
  const batch = (overrides: Partial<LocalKaijuBatch> = {}): LocalKaijuBatch => ({
    id: '007',
    slug: 'sample',
    name: 'Sample Kaiju',
    type: 'Vinyl',
    rarity: 'Rare',
    essence: 'A sample',
    availability: 'Secondary',
    colors: ['Green'],
    characterDescription: 'A sample Kaiju for tests.',
    physicalDescription: 'Vinyl, 10 cm.',
    images: { physical: ['https://images.example/sample.png'], lifestyle: [], detail: [], concept: [], packaging: [] },
    estimatedSupply: 150,
    discoveredDate: '2019-03-01',
    ...overrides,
  })

  const allValues = (value: unknown): unknown[] =>
    value && typeof value === 'object' ? Object.values(value).flatMap(allValues) : [value]

  it('knows a real currency from a token symbol', () => {
    expect(isIsoCurrency('GBP')).toBe(true)
    expect(isIsoCurrency('USD')).toBe(true)
    expect(isIsoCurrency('ETH')).toBe(false)
    expect(isIsoCurrency('gbp')).toBe(false)
    expect(isIsoCurrency(undefined)).toBe(false)
  })

  it('has a price only when an amount and a real currency are entered', () => {
    expect(batchPrice(batch())).toBeNull()
    expect(batchPrice(batch({ productInfo: { price: 0.05, currency: 'ETH' } }))).toBeNull()
    expect(batchPrice(batch({ productInfo: { price: 0.05 } }))).toBeNull()
    expect(batchPrice(batch({ productInfo: { price: 0, currency: 'GBP' } }))).toBeNull()
    expect(batchPrice(batch({ productInfo: { price: 45, currency: 'gbp' } }))).toEqual({ amount: 45, currency: 'GBP' })
  })

  it('describes a batch with no stated price without inventing an offer', () => {
    for (const productInfo of [undefined, { condition: 'New' }, { price: 0.05, currency: 'ETH' }]) {
      const data = generateBatchStructuredData(batch({ productInfo })) as Record<string, unknown>
      expect(data['@type']).toBe('CreativeWork')
      expect(data).not.toHaveProperty('offers')
      expect(JSON.stringify(data)).not.toMatch(/ETH"|priceCurrency|UsedCondition|undefined|null/)
      expect(data.url).toBe('https://cryptokaiju.io/kaijudex/sample/')
      expect(allValues(data).every(value => value !== undefined && value !== null && value !== '')).toBe(true)
    }
  })

  it('describes a priced batch as a product with a complete offer', () => {
    const data = generateBatchStructuredData(
      batch({ availability: 'Mintable', productInfo: { price: 45, currency: 'GBP', condition: 'New' } }),
    ) as { '@type': string; offers: Record<string, unknown> }
    expect(data['@type']).toBe('Product')
    expect(data.offers).toMatchObject({
      '@type': 'Offer',
      price: 45,
      priceCurrency: 'GBP',
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
    })
    expect(allValues(data).every(value => value !== undefined && value !== null && value !== '')).toBe(true)
  })

  it('states a condition only when the CMS gives one', () => {
    const data = generateBatchStructuredData(batch({ productInfo: { price: 45, currency: 'GBP' } })) as {
      offers: Record<string, unknown>
    }
    expect(data.offers).not.toHaveProperty('itemCondition')
    expect(data.offers.availability).toBe('https://schema.org/OutOfStock')
  })

  it('uses the Open Graph product values in link previews', () => {
    expect(batchProductMeta(batch({ productInfo: { condition: 'New' } }))).toMatchObject({
      'product:availability': 'oos',
      'product:condition': 'new',
    })
    const mintable = batchProductMeta(batch({ availability: 'Mintable', productInfo: { price: 0.05, currency: 'ETH' } }))
    expect(mintable['product:availability']).toBe('instock')
    expect(mintable).not.toHaveProperty('product:price:amount')
    expect(mintable).not.toHaveProperty('product:price:currency')
    expect(mintable).not.toHaveProperty('product:condition')
    expect(batchProductMeta(batch({ productInfo: { price: 45, currency: 'GBP' } }))).toMatchObject({
      'product:price:amount': '45',
      'product:price:currency': 'GBP',
    })
  })
})
