// Guards on loading, empty and error states, and on the site not depending on
// the wallet service to load. Checked against the source, without a browser.
import { describe, expect, it, vi } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { openWalletConnect } from '@/lib/walletSession'

const ROOT = path.resolve(__dirname, '../../..')
const SRC = path.join(ROOT, 'src')

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

const source = walk(SRC)
  .filter(file => /\.(ts|tsx)$/.test(file) && !file.includes('__tests__') && !file.includes(`${path.sep}test${path.sep}`))
  .map(file => ({ path: path.relative(ROOT, file), text: readFileSync(file, 'utf8') }))
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8')
const importsOf = (text: string) => [...text.matchAll(/from\s+["']([^"']+)["']/g)].map(match => match[1])

describe('messages and failures', () => {
  it('no page uses a browser alert, confirm or prompt box', () => {
    const offenders = source.filter(file => /(^|[^.\w])(alert|confirm|prompt)\(/.test(file.text)).map(file => file.path)
    expect(offenders).toEqual([])
  })

  it('the site has a 404 page, an error page, and a last-resort error page', () => {
    for (const file of ['not-found.tsx', 'error.tsx', 'global-error.tsx']) {
      expect(existsSync(path.join(SRC, 'app', file)), file).toBe(true)
    }
    expect(read('src/app/not-found.tsx')).toMatch(/robots:\s*\{\s*index:\s*false/)
    // The last resort replaces the whole document and must not lean on the rest of the site.
    const lastResort = read('src/app/global-error.tsx')
    expect(lastResort).toMatch(/<html/)
    expect(importsOf(lastResort)).toEqual(['react'])
  })

  it('every error page offers a way to try again', () => {
    const errorPages = source.filter(file => /(^|\/)(global-)?error\.tsx$/.test(file.path))
    expect(errorPages.length).toBeGreaterThanOrEqual(5)
    for (const page of errorPages) {
      expect(page.text, page.path).toMatch(/'use client'/)
      expect(page.text, page.path).toMatch(/reset/)
    }
    expect(read('src/components/shared/ContentUnavailable.tsx')).toMatch(/onClick=\{reset\}/)
  })

  it('pages that can turn out not to exist have no streamed loading state', () => {
    // A loading.tsx makes the server start its answer before it knows whether
    // the page exists, so a missing token, batch or post would answer 200
    // instead of 404.
    for (const route of ['kaiju/[tokenId]', 'kaijudex/[slug]', 'blog/[slug]']) {
      expect(existsSync(path.join(SRC, 'app', route, 'loading.tsx')), route).toBe(false)
    }
  })

  it('every button either does something or submits a form', () => {
    const dead: string[] = []
    for (const file of source.filter(item => item.path.endsWith('.tsx'))) {
      for (const match of file.text.matchAll(/<(?:motion\.)?button\b([^>]|=>)*>/g)) {
        const tag = match[0]
        if (/onClick|type="submit"|\{\.\.\./.test(tag)) continue
        // A button inside a form submits it unless it says otherwise.
        if (!/type=/.test(tag) && /<form\b/.test(file.text)) continue
        dead.push(`${file.path}: ${tag.replace(/\s+/g, ' ').slice(0, 80)}`)
      }
    }
    expect(dead).toEqual([])
  })

  it('every image the About page shows is in the project', () => {
    const about = read('src/components/pages/AboutPageClient.tsx')
    const images = [...about.matchAll(/src="(\/[^"]+\.(?:png|jpe?g|svg|webp))"/g)].map(match => match[1])
    for (const image of images) expect(existsSync(path.join(ROOT, 'public', image)), image).toBe(true)
  })

  it('the lookup page keeps the search in its address, where the site tells search engines it is', () => {
    const lookup = read('src/app/nft/page.tsx')
    expect(lookup).toMatch(/searchParams\.set\('q'/)
    expect(lookup).toMatch(/URLSearchParams\(window\.location\.search\)\.get\('q'\)/)
    expect(read('src/lib/structured-data.ts')).toMatch(/\/nft\/?\?q=\{search_term_string\}/)
  })
})

describe('the wallet service is optional for loading the site', () => {
  it('setting up the wallet service cannot fail when its project ID is missing', () => {
    // The settings file and the store every page loads never throw at import.
    for (const file of ['src/lib/walletConfig.ts', 'src/lib/wallets.ts', 'src/lib/walletSession.ts']) {
      expect(read(file), file).not.toMatch(/\bthrow\b/)
    }
    expect(read('src/lib/wallet/store.ts')).toMatch(/if \(!walletConfigured\) return Promise\.reject\(new WalletUnavailableError\(\)\)/)
  })

  it('loads without a project ID, with wallet features reported as unavailable', async () => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_REOWN_PROJECT_ID', '')
    const config = await import('@/lib/walletConfig')
    expect(config.walletConfigured).toBe(false)
    const store = await import('@/lib/wallet/store')
    expect(store.getWalletState()).toEqual({ address: null, status: 'idle' })
    await expect(store.loadWallet()).rejects.toMatchObject({ name: 'WalletUnavailableError' })

    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_REOWN_PROJECT_ID', ' abc123 ')
    const configured = await import('@/lib/walletConfig')
    expect(configured.REOWN_PROJECT_ID).toBe('abc123')
    expect(configured.walletConfigured).toBe(true)
    vi.unstubAllEnvs()
  })

  it('only the wallet button, minting, the shipping payment and adding funds use the wallet service', () => {
    const users = source
      .filter(file => importsOf(file.text).some(name => name === '@/lib/wallet/store' || name === '@/lib/sendOnMainnet'))
      .map(file => file.path)
      .sort()
    expect(users).toEqual([
      'src/app/my-kaiju/page.tsx',
      'src/app/success/page.tsx',
      'src/components/checkout/TopUpDialog.tsx',
      'src/components/home/HeroSection.tsx',
      'src/components/providers/WalletBoot.tsx',
      'src/components/shared/SharedConnectButton.tsx',
      'src/lib/sendOnMainnet.ts',
    ])
    // Each of the ones that can start something copes with it being absent.
    for (const user of users.filter(user => !/my-kaiju|sendOnMainnet/.test(user))) {
      expect(read(user), user).toMatch(/!walletConfigured|walletConfigured \? \(/)
    }
  })

  it('nothing reads the blockchain through the wallet library', () => {
    const readers = source.filter(file => /\b(readContract|useReadContract|getPublicClient)\b/.test(file.text))
    expect(readers.map(file => file.path)).toEqual([])
    // Lookups and the home page numbers go through the site's own read client.
    expect(importsOf(read('src/lib/services/BlockchainCryptoKaijuService.ts'))).toContain('@/lib/chainRead')
    expect(importsOf(read('src/lib/chainStats.ts'))).toContain('@/lib/chainRead')
  })

  it('wallet apps are told the right site address', () => {
    // One description of the site, used by the connect window and the top-up window.
    const wallets = read('src/lib/wallets.ts')
    expect(wallets).toMatch(/url: 'https:\/\/cryptokaiju\.io'/)
    expect(wallets).not.toMatch(/cryptokaiju\.com/)
    expect(wallets).toMatch(/logoUrl: 'https:\/\/cryptokaiju\.io\//)
    const engine = read('src/lib/wallet/engine.ts')
    expect(engine).toMatch(/name: APP_METADATA\.name,/)
    expect(engine).toMatch(/icons: \[APP_METADATA\.logoUrl\],/)
    // Previews and local copies introduce themselves by their own address.
    expect(engine).toMatch(/url: typeof window === 'undefined' \? APP_METADATA\.url : window\.location\.origin,/)
    expect(engine).not.toMatch(/cryptokaiju\.com/)
  })
})

describe('openWalletConnect', () => {
  it('presses the connect button and says whether there was one', () => {
    const click = vi.fn()
    expect(openWalletConnect({ querySelector: () => ({ disabled: false, click }) as any })).toBe(true)
    expect(click).toHaveBeenCalledTimes(1)
    expect(openWalletConnect({ querySelector: () => null })).toBe(false)
    expect(openWalletConnect({ querySelector: () => ({ disabled: true, click }) as any })).toBe(false)
    expect(click).toHaveBeenCalledTimes(1)
    expect(openWalletConnect(null)).toBe(false)
  })
})
