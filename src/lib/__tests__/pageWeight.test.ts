// Guards on page weight that can be checked without building the site.
// The JavaScript budgets themselves are checked after the build, by
// scripts/check-bundle-size.mjs.
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../../..')
const SRC = path.join(ROOT, 'src')
const PUBLIC = path.join(ROOT, 'public')
const KB = 1024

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
const size = (publicPath: string) => statSync(path.join(PUBLIC, publicPath)).size

describe('home page media', () => {
  // The home page's steps and designs are written in one content file.
  const home = read('src/content/home.ts')
  const media = [...home.matchAll(/["'](\/(?:images|videos)\/[^"']+)["']/g)].map(match => match[1])

  it('lists the media the home page uses', () => {
    expect(media.filter(file => file.startsWith('/videos/')).length).toBeGreaterThanOrEqual(6)
    expect(media.filter(file => file.startsWith('/images/')).length).toBe(8)
  })

  it('every file exists', () => {
    for (const file of media) expect(() => size(file), file).not.toThrow()
  })

  it('no video is larger than 500 KB and no poster larger than 60 KB', () => {
    for (const file of media.filter(item => /\.(mp4|webm)$/.test(item))) {
      expect(size(file), file).toBeLessThanOrEqual(500 * KB)
    }
    for (const file of media.filter(item => /poster/.test(item))) {
      expect(size(file), file).toBeLessThanOrEqual(60 * KB)
    }
  })

  it('no product image source is larger than 1 MB', () => {
    // These are the files the image optimiser starts from; visitors get a far smaller version.
    for (const file of media.filter(item => item.startsWith('/images/'))) {
      expect(size(file), file).toBeLessThanOrEqual(1024 * KB)
    }
  })

  it('every video in public/videos is one the site uses', () => {
    const used = new Set(media.filter(file => file.startsWith('/videos/')).map(file => path.basename(file)))
    expect(readdirSync(path.join(PUBLIC, 'videos')).filter(file => !file.startsWith('.')).sort()).toEqual([...used].sort())
  })

  it('each step has an MP4 and a poster', () => {
    const steps = [...home.matchAll(/video:\s*\{([^}]*)\}/g)].map(match => match[1])
    expect(steps).toHaveLength(3)
    for (const step of steps) {
      expect(step).toMatch(/mp4:\s*"\/videos\/[^"]+\.mp4"/)
      expect(step).toMatch(/poster:\s*"\/videos\/[^"]+\.(webp|jpg)"/)
    }
  })
})

describe('media loading', () => {
  it('videos are not downloaded before they are needed', () => {
    const videos = source.filter(file => /<video\b/.test(file.text))
    expect(videos.map(file => file.path)).toEqual(['src/components/shared/PolaroidCard.tsx'])
    expect(videos[0].text).toContain('preload="none"')
    expect(videos[0].text).toContain('poster={video.poster}')
    expect(videos[0].text).not.toMatch(/preload="auto"|autoPlay/)
  })

  it('the home page product cards use optimised images and hold back the hidden side', () => {
    const cards = read('src/components/home/MysteriesSection.tsx')
    expect(cards).not.toMatch(/<img\b|motion\.img/)
    expect(cards).toContain("from 'next/image'")
    expect(cards).toMatch(/\{backWanted && \(/)
  })

  it('the catalogue cards hold back the hidden side too', () => {
    const cards = read('src/components/pages/KaijudexPageClient.tsx')
    expect(cards).not.toMatch(/motion\.img/)
    expect(cards).toMatch(/\{backWanted && \(/)
  })

  it('every image that fills its box says how wide that box is', () => {
    const missing: string[] = []
    for (const file of source) {
      for (const match of file.text.matchAll(/<Image\b[\s\S]*?\/>/g)) {
        if (/\n\s*fill\b|\sfill\s/.test(match[0]) && !/\bsizes=/.test(match[0])) {
          missing.push(`${file.path}:${file.text.slice(0, match.index).split('\n').length}`)
        }
      }
    }
    expect(missing).toEqual([])
  })
})

describe('JavaScript', () => {
  it('the build does not force every dependency into one file', () => {
    const config = read('next.config.js')
    expect(config).not.toMatch(/splitChunks|cacheGroups/)
  })

  it('the wallet interface is loaded on demand outside the wallet pages', () => {
    const staticImporters = source
      .filter(file => /^import SharedConnectButton from/m.test(file.text))
      .map(file => file.path)
      .sort()
    expect(staticImporters).toEqual(['src/app/my-kaiju/page.tsx', 'src/app/success/page.tsx'])

    const header = read('src/components/shared/HeaderConnectButton.tsx')
    expect(header).not.toMatch(/^import [^\n]*SharedConnectButton/m)
    expect(header).toMatch(/dynamic\(\s*\(\) =>\s*import\('@\/components\/shared\/SharedConnectButton'\)/)
    expect(header).toContain('{ ssr: false }')
    // The plain button stays until the real one is there, and a press or focus is handed over.
    expect(header).toMatch(/\{!ready && \(/)
    expect(header).toMatch(/owed\.current === 'press'\) button\.click\(\)/)
    expect(header).toMatch(/else button\.focus\(\)/)

    const connectButtonUsers = source.filter(file => /\bConnectButton\b[^']*from 'thirdweb\/react'/.test(file.text)).map(file => file.path)
    expect(connectButtonUsers).toEqual(['src/components/shared/SharedConnectButton.tsx'])
  })

  it('the page shell does not import the wallet library directly', () => {
    expect(read('src/app/layout.tsx')).not.toMatch(/from 'thirdweb/)
    expect(read('src/components/layout/Header.tsx')).not.toMatch(/from 'thirdweb|SharedConnectButton/)
  })

  it('menu links do not fetch the collection page ahead of time', () => {
    expect(read('src/components/layout/Header.tsx')).toMatch(/href\.startsWith\('\/my-kaiju'\) \? false : undefined/)
  })

  it('redirects written in next.config.js end with a slash, so they do not redirect twice', () => {
    const destinations = [...read('next.config.js').matchAll(/destination:\s*'([^']+)'/g)].map(match => match[1])
    expect(destinations.length).toBeGreaterThan(0)
    for (const destination of destinations) expect(destination, destination).toMatch(/\/$/)
  })
})
