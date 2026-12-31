// Guards on the accessibility fixes that can be checked from the source.
// The rendered pages are checked with an automated accessibility checker in a
// browser; these tests stop the specific faults from being written again.
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../../..')
const SRC = path.join(ROOT, 'src')

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

const components = walk(SRC)
  .filter(file => file.endsWith('.tsx'))
  .map(file => ({ path: path.relative(ROOT, file), text: readFileSync(file, 'utf8') }))
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8')
const css = read('src/app/globals.css')

/* --------------------------------- colour --------------------------------- */

function luminance(hex: string): number {
  const channel = (index: number) => {
    const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2)
}
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}
const token = (name: string) => {
  const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!match) throw new Error(`no hex value for ${name}`)
  return match[1]
}

describe('colour contrast', () => {
  const NAVY = '#1f2760'

  it('checks the contrast sum itself against known pairs', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
  })

  it('the pink used for text and solid fills reaches 4.5:1 on the light backgrounds and under white text', () => {
    const deep = token('kaiju-pink-deep')
    for (const background of ['#ffffff', '#f9fafb', '#ffedef']) {
      expect(contrast(deep, background), background).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('the pink used on dark backgrounds reaches 4.5:1 on navy', () => {
    expect(contrast(token('kaiju-pink-light'), NAVY)).toBeGreaterThanOrEqual(4.5)
  })

  it('pink text and pink fills use the readable pink', () => {
    expect(css).toMatch(/--text-color-kaiju-pink:\s*var\(--color-kaiju-pink-deep\)/)
    expect(css).toMatch(/--background-color-kaiju-pink:\s*var\(--color-kaiju-pink-deep\)/)
  })

  it('the faded navy that was too pale to read on white is not used for text', () => {
    const users = components.filter(file => /text-kaiju-navy\/(60|50|40|30)\b/.test(file.text)).map(file => file.path)
    expect(users).toEqual([])
  })

  it('pink text on the always-dark shipping page and mint dialog uses the light pink', () => {
    for (const file of ['src/app/success/page.tsx', 'src/components/shared/MintSuccessModal.tsx']) {
      expect(read(file), file).not.toMatch(/(?<![:\w-])text-kaiju-pink(?![-\w])/)
    }
  })
})

/* --------------------------------- motion --------------------------------- */

describe('reduced motion', () => {
  it('the stylesheet stops animations and smooth scrolling for visitors who ask for less motion', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(block).toMatch(/scroll-behavior:\s*auto/)
    expect(block).toMatch(/animation-iteration-count:\s*1\s*!important/)
    expect(block).toMatch(/transition-duration:\s*0\.01ms\s*!important/)
  })

  it('no animation is written to repeat for ever without the reduced-motion check', () => {
    const users = components.filter(file => /\bInfinity\b/.test(file.text)).map(file => file.path)
    expect(users).toEqual([])
  })

  it('scripted scrolling asks before scrolling smoothly', () => {
    const users = components.filter(file => /behavior:\s*['"]smooth['"]/.test(file.text)).map(file => file.path)
    expect(users).toEqual([])
  })

  it('animations skip movement when the device asks for reduced motion', () => {
    expect(read('src/components/providers/AppProviders.tsx')).toContain('<MotionConfig reducedMotion="user">')
  })

  it('the home page videos do not start on their own under reduced motion, and can be paused', () => {
    const card = read('src/components/shared/PolaroidCard.tsx')
    expect(card).toMatch(/if \(!isInView \|\| prefersReducedMotion\(\)\) return/)
    expect(card).toMatch(/aria-label=\{`\$\{playing \? 'Pause' : 'Play'\} animation/)
  })
})

/* -------------------------------- structure -------------------------------- */

describe('page structure', () => {
  it('the first thing on every page is a link that skips to the content', () => {
    const layout = read('src/app/layout.tsx')
    const body = layout.slice(layout.indexOf('<body'))
    expect(body.indexOf('className="skip-link"')).toBeGreaterThan(0)
    expect(body.indexOf('className="skip-link"')).toBeLessThan(body.indexOf('<AppProviders>'))
    expect(css).toMatch(/\.skip-link:focus\s*\{[^}]*translateY\(0\)/)
  })

  it('every page has the main landmark the skip link points at', () => {
    const withHeader = components.filter(file => /<Header\s*\/>/.test(file.text) && !file.path.endsWith('Header.tsx'))
    expect(withHeader.length).toBeGreaterThan(10)
    for (const file of withHeader) {
      const mains = file.text.match(/<main\b[^>]*>/g) ?? []
      expect(mains.length, file.path).toBeGreaterThan(0)
      for (const main of mains) expect(main, file.path).toContain('id="main-content"')
    }
  })

  it('keyboard focus is always shown', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px solid/)
  })

  it('no page writes a head element into its body', () => {
    const offenders = components
      .filter(file => !file.path.endsWith('app/layout.tsx') && /<head[\s>]/.test(file.text))
      .map(file => file.path)
    expect(offenders).toEqual([])
  })
})

/* -------------------------------- controls -------------------------------- */

// The opening tag that starts at `start`, allowing for the ">" of an arrow function inside it.
function openingTag(text: string, start: number): string {
  let depth = 0
  for (let index = start; index < text.length; index++) {
    const char = text[index]
    if (char === '{') depth++
    else if (char === '}') depth--
    else if (char === '>' && depth === 0) return text.slice(start, index + 1)
  }
  return text.slice(start)
}

describe('controls', () => {
  it('the only clickable non-controls are dialog backdrops, their panels, and tiles marked up as buttons', () => {
    const offenders: string[] = []
    for (const file of components) {
      for (const match of file.text.matchAll(/<(div|span|motion\.div|motion\.span|li|img)\b/g)) {
        const tag = openingTag(file.text, match.index!)
        if (!/\bonClick=/.test(tag)) continue
        // A backdrop that closes its dialog, the panel that stops that click, or a tile given a button's role and keys.
        const allowed = /stopPropagation/.test(tag) || /onClick=\{onClose\}/.test(tag)
        if (!allowed) offenders.push(`${file.path}:${file.text.slice(0, match.index).split('\n').length}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('every dialog is labelled, modal, and keeps focus inside it', () => {
    const dialogs = components.filter(file => /\srole="dialog"/.test(file.text))
    expect(dialogs.map(file => file.path).sort()).toEqual([
      'src/components/blog/Gallery.tsx',
      'src/components/checkout/TopUpDialog.tsx',
      'src/components/pages/BatchDetailPageClient.tsx',
      'src/components/shared/MintSuccessModal.tsx',
    ])
    for (const file of dialogs) {
      expect(file.text, file.path).toContain('aria-modal="true"')
      expect(file.text, file.path).toMatch(/aria-label(ledby)?=/)
      // The top-up window is only on the page while it is open.
      expect(file.text, file.path).toMatch(/useDialog<HTMLDivElement>\((isOpen|true), onClose\)/)
    }
  })

  it('menus and answers that open and close say so, and are unreachable while closed', () => {
    const header = read('src/components/layout/Header.tsx')
    expect(header.match(/aria-expanded=\{/g)).toHaveLength(2)
    expect(header).toContain('aria-controls="mobile-menu"')
    expect(header).toContain('aria-controls="account-menu"')
    expect(header.match(/\bCLOSED\b/g)!.length).toBeGreaterThanOrEqual(3)

    const faq = read('src/components/pages/FAQPageClient.tsx')
    expect(faq).toContain('aria-expanded={isOpen}')
    expect(faq).toContain('aria-controls={panelId}')
    expect(faq).toMatch(/isOpen \? 'visible' : CLOSED_PANEL/)
  })

  it('cards that turn over have a button for it, not only hover', () => {
    for (const file of ['src/components/home/MysteriesSection.tsx', 'src/components/pages/KaijudexPageClient.tsx']) {
      const text = read(file)
      expect(text, file).toMatch(/\{isFlipped \? 'Show collectible' : 'Show NFT'\}/)
      expect(text, file).not.toMatch(/Hover to (flip|see)/)
    }
  })

  it('the side of a card that faces away is not drawn, so its labels cannot show through mirrored', () => {
    for (const file of ['src/components/home/MysteriesSection.tsx', 'src/components/pages/KaijudexPageClient.tsx']) {
      const text = read(file)
      // Front: hidden once flipped. Back: hidden until flipped.
      expect(text, file).toMatch(/rotateY\(180deg\)' : 'rotateY\(0deg\)',[\s\S]{0,260}?visibility: isFlipped \? 'hidden' : 'visible'/)
      expect(text, file).toMatch(/rotateY\(0deg\)' : 'rotateY\(-180deg\)',[\s\S]{0,260}?visibility: isFlipped \? 'visible' : 'hidden'/)
    }
  })

  it('the shipping form ties each error to its field', () => {
    const page = read('src/app/success/page.tsx')
    expect(page).toContain('aria-invalid={error ? true : undefined}')
    expect(page).toContain('aria-describedby={error ? `${id}-error` : undefined}')
    expect(page).toContain('name={id}')
    expect(page).toMatch(/document\.getElementById\(first\)\?\.focus\(\)/)
    expect(page.match(/role="alert"/g)!.length).toBeGreaterThanOrEqual(3)
  })

  it('search fields have a name that is not just placeholder text', () => {
    const fields = components.flatMap(file =>
      [...file.text.matchAll(/<input\b[^>]*>/g)].map(match => ({ path: file.path, tag: match[0] })),
    )
    expect(fields.length).toBeGreaterThan(3)
    for (const field of fields) {
      expect(field.tag, field.path).toMatch(/\b(id|aria-label)=/)
    }
  })
})
