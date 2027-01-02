// Checks on the things a crawler or a shared link depends on: every file the
// code points at exists, titles name the brand once, redirects land on a
// real page in one hop, and robots.txt and the sitemap say what the pages do.
import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import robots from '@/app/robots'
import { canonicalPath, generatePageMetadata, pageTitle, renderedTitle, seoPages } from '@/lib/seo'

const ROOT = process.cwd()
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap(name => {
    const path = `${dir}/${name}`
    if (statSync(join(ROOT, path)).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path)
    return /\.(ts|tsx|json|xml)$/.test(name) ? [path] : []
  })
}

/** Pages of the site that exist as files, as addresses with a trailing slash. */
function staticRoutes(): string[] {
  const walk = (dir: string, route: string): string[] =>
    readdirSync(join(ROOT, dir)).flatMap(name => {
      const path = `${dir}/${name}`
      if (statSync(join(ROOT, path)).isDirectory()) {
        return name.startsWith('[') || name === 'api' ? [] : walk(path, `${route}${name}/`)
      }
      return name === 'page.tsx' ? [route] : []
    })
  return walk('src/app', '/')
}

describe('files the code points at', () => {
  const files = [...sourceFiles('src'), 'public/browserconfig.xml']
  const assetPattern =
    /["'`(](\/(?:images|videos|icons)\/[A-Za-z0-9_./ -]+\.(?:png|jpe?g|svg|webp|gif|mp4|webm|ico)|\/[A-Za-z0-9_-]+\.(?:png|ico|svg|xml|json))["'`)]/g

  it('all exist in public/ (or as a Next metadata file)', () => {
    const missing: string[] = []
    let checked = 0
    for (const file of files) {
      for (const match of read(file).matchAll(assetPattern)) {
        const asset = match[1]
        checked += 1
        const served =
          existsSync(join(ROOT, 'public', asset)) ||
          // favicon.ico and manifest.json are served from src/app by Next.
          (['/favicon.ico', '/manifest.json'].includes(asset) && existsSync(join(ROOT, 'src/app', asset)))
        if (!served) missing.push(`${asset} (in ${file})`)
      }
    }
    expect(missing).toEqual([])
    expect(checked).toBeGreaterThan(40)
  })

  it('include the default share image, at the size the tags declare', () => {
    const image = readFileSync(join(ROOT, 'public/images/og-default.jpg'))
    // JPEG: find the frame header (SOF0/SOF2) and read height and width.
    let offset = 2
    let size: { width: number; height: number } | null = null
    while (offset < image.length) {
      const marker = image[offset + 1]
      const length = image.readUInt16BE(offset + 2)
      if (marker === 0xc0 || marker === 0xc2) {
        size = { height: image.readUInt16BE(offset + 5), width: image.readUInt16BE(offset + 7) }
        break
      }
      offset += 2 + length
    }
    expect(size).toEqual({ width: 1200, height: 630 })
  })

  it('no longer mention image routes or placeholders that do not exist', () => {
    const source = files.map(read).join('\n')
    expect(source).not.toContain('/api/og/')
    expect(source).not.toContain('your-google-verification-code')
    expect(source).not.toContain('/kaijudx/')
    expect(source).not.toContain('/#mint')
  })
})

describe('page titles', () => {
  const brandCount = (title: string) => title.match(/cryptokaiju/gi)?.length ?? 0

  it('name the brand exactly once on every configured page', () => {
    for (const [path, page] of Object.entries(seoPages)) {
      expect(brandCount(renderedTitle(page.title)), `${path}: ${renderedTitle(page.title)}`).toBe(1)
    }
  })

  it('leave the brand to the layout unless the title already has it', () => {
    expect(pageTitle('Kaijudex')).toBe('Kaijudex')
    expect(pageTitle('Kaijudex | CryptoKaiju')).toBe('Kaijudex')
    expect(pageTitle('CryptoKaiju FAQs - CryptoKaiju')).toEqual({ absolute: 'CryptoKaiju FAQs' })
    expect(pageTitle('About CryptoKaiju')).toEqual({ absolute: 'About CryptoKaiju' })
    expect(renderedTitle('Uri - Vinyl Collectible')).toBe('Uri - Vinyl Collectible | CryptoKaiju')
    expect(renderedTitle('Uri - Vinyl Collectible | CryptoKaiju')).toBe('Uri - Vinyl Collectible | CryptoKaiju')
  })

  it('are not written with the brand suffix in the pages themselves', () => {
    const offenders = sourceFiles('src/app').filter(file => /title:\s*['"`][^'"`]*\|\s*CryptoKaiju['"`]/.test(
      // Open Graph and share titles are shown without the layout, so they may carry the brand.
      read(file).replace(/(openGraph|twitter):\s*\{[\s\S]*?\n {2}\},/g, '')
    ))
    expect(offenders).toEqual([])
  })
})

describe('page metadata', () => {
  it('uses addresses that end with a slash, and the share image that exists', () => {
    expect(canonicalPath('/about')).toBe('/about/')
    expect(canonicalPath('/')).toBe('/')
    expect(canonicalPath('kaijudex/uri/')).toBe('/kaijudex/uri/')

    const about = generatePageMetadata('/about')
    expect(about.alternates?.canonical).toBe('/about/')
    expect(about.openGraph).toMatchObject({ url: '/about/', images: [{ url: '/images/og-default.jpg', width: 1200, height: 630 }] })
  })

  it('keeps the wallet collection and the shipping form out of search results', () => {
    expect(generatePageMetadata('/my-kaiju').robots).toEqual({ index: false, follow: true })
    expect(generatePageMetadata('/success').robots).toEqual({ index: false, follow: true })
    expect(generatePageMetadata('/admin/batch').robots).toEqual({ index: false, follow: true })
    expect(generatePageMetadata('/nft').robots).toMatchObject({ index: true })
    expect(generatePageMetadata('/terms').robots).toMatchObject({ index: true })
  })

  it('gives every configured page its own address when shared', () => {
    for (const path of Object.keys(seoPages)) {
      const metadata = generatePageMetadata(path)
      expect(metadata.openGraph?.url, path).toBe(canonicalPath(path))
      expect(metadata.alternates?.canonical, path).toBe(canonicalPath(path))
    }
    // Static pages take their metadata from the table, so none inherits the home page's.
    const pages = staticRoutes().filter(route => route !== '/')
    const configured = Object.keys(seoPages).map(canonicalPath)
    expect(pages.filter(route => !configured.includes(route) && !['/kaijudex/', '/blog/'].includes(route))).toEqual([])
  })

  it('exists for every page that runs in the browser', () => {
    const pages = sourceFiles('src/app').filter(file => file.endsWith('/page.tsx'))
    const without = pages.filter(file => {
      if (!/^'use client'/m.test(read(file))) return false
      const layout = file.replace(/page\.tsx$/, 'layout.tsx')
      return !(existsSync(join(ROOT, layout)) && /export const metadata/.test(read(layout)))
    })
    expect(without).toEqual([])
  })
})

describe('robots.txt and the sitemap', () => {
  it('allows crawling, keeps the artwork route open, and names the sitemap', () => {
    const rules = robots()
    expect(rules.sitemap).toBe('https://cryptokaiju.io/sitemap.xml')
    const rule = Array.isArray(rules.rules) ? rules.rules[0] : rules.rules
    expect(rule.allow).toBe('/')
    const disallowed = ([] as string[]).concat(rule.disallow ?? [])
    expect(disallowed).toEqual(['/api/orders/', '/api/opensea/', '/api/health/', '/api/admin/'])
    // A page marked noindex must stay crawlable, or the mark is never seen.
    for (const path of ['/my-kaiju/', '/success/', '/admin/batch/', '/api/ipfs/']) {
      expect(disallowed.some(prefix => path.startsWith(prefix))).toBe(false)
    }
  })

  it('lists the policy pages, not the noindex ones, and invents no dates', () => {
    const source = read('src/app/sitemap.ts')
    expect(source).toContain('/privacy')
    expect(source).toContain('/terms')
    expect(source).not.toContain('/my-kaiju')
    expect(source).not.toContain('/success')
    expect(source).not.toMatch(/lastModified:\s*new Date\(\)/)
  })
})

describe('redirects in vercel.json', () => {
  const redirects: Array<{ source: string; destination: string; permanent?: boolean }> = JSON.parse(read('vercel.json')).redirects
  const routes = staticRoutes()

  it('each go straight to an address with a trailing slash', () => {
    expect(redirects.filter(redirect => !redirect.destination.endsWith('/'))).toEqual([])
  })

  it('each land on a page of this site', () => {
    const unknown = redirects.filter(
      ({ destination }) => !routes.includes(destination) && !/^\/kaijudex\/[a-z0-9-]+\/$/.test(destination)
    )
    expect(unknown).toEqual([])
  })

  it('never point at another redirect', () => {
    const sources = new Set(redirects.map(redirect => redirect.source))
    expect(redirects.filter(redirect => sources.has(redirect.destination))).toEqual([])
  })
})

describe('the web app manifest', () => {
  it('lists only icons that exist', () => {
    const manifest = JSON.parse(read('src/app/manifest.json'))
    const missing = manifest.icons.filter((icon: { src: string }) => !existsSync(join(ROOT, 'public', icon.src)))
    expect(missing).toEqual([])
    expect(manifest.icons.length).toBeGreaterThan(0)
  })
})
