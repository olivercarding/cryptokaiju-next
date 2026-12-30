import { describe, expect, it } from 'vitest'
import {
  contentfulFileUrl,
  instagramEmbedUrl,
  jsonForScript,
  safeLink,
  tweetUrl,
  videoEmbedUrl,
} from '@/lib/safeUrl'

describe('safeLink', () => {
  it('allows links to other sites, mail links and pages on this site', () => {
    expect(safeLink('https://opensea.io/collection/cryptokaiju')).toEqual({ href: 'https://opensea.io/collection/cryptokaiju', external: true })
    expect(safeLink('http://example.com/a?b=1')).toEqual({ href: 'http://example.com/a?b=1', external: true })
    expect(safeLink('  https://example.com  ')?.href).toBe('https://example.com/')
    expect(safeLink('mailto:hello@example.com')).toEqual({ href: 'mailto:hello@example.com', external: true })
    expect(safeLink('/kaijudex/genesis')).toEqual({ href: '/kaijudex/genesis', external: false })
    expect(safeLink('#mint')).toEqual({ href: '#mint', external: false })
  })

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'java\nscript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'blob:https://example.com/1',
    'file:///etc/passwd',
    '//evil.example/path',
    '/\\evil.example',
    '/ok\\evil',
    'https://user:pass@example.com/',
    'kaijudex/genesis',
    'mailto:a@b.com"><script>',
    '',
    '   ',
  ])('refuses %j', value => {
    expect(safeLink(value)).toBeNull()
  })

  it('refuses values that are not text, and very long values', () => {
    expect(safeLink(undefined)).toBeNull()
    expect(safeLink({ href: 'https://example.com' })).toBeNull()
    expect(safeLink(`https://example.com/${'a'.repeat(3000)}`)).toBeNull()
  })

  it('returns a normalised address, so markup characters are encoded', () => {
    expect(safeLink('https://example.com/"><img src=x onerror=alert(1)>')?.href).toBe(
      'https://example.com/%22%3E%3Cimg%20src=x%20onerror=alert(1)%3E'
    )
  })
})

describe('videoEmbedUrl', () => {
  it('builds the player address from the video ID only', () => {
    const expected = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    expect(videoEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(expected)
    expect(videoEmbedUrl('https://youtu.be/dQw4w9WgXcQ?t=10')).toBe(expected)
    expect(videoEmbedUrl('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe(expected)
    expect(videoEmbedUrl('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe(expected)
    expect(videoEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x', true)).toBe(`${expected}?autoplay=1`)
    expect(videoEmbedUrl('https://vimeo.com/123456789')).toBe('https://player.vimeo.com/video/123456789')
    expect(videoEmbedUrl('https://player.vimeo.com/video/123456789?h=abc')).toBe('https://player.vimeo.com/video/123456789')
  })

  it.each([
    'https://evil.example/watch?v=dQw4w9WgXcQ',
    'https://evil.example/?u=youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
    'https://evil.example/vimeo.com/123456',
    'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ"onload="x',
    'javascript:alert(1)//youtube.com/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/channels/staff',
    '',
  ])('refuses %j', value => {
    expect(videoEmbedUrl(value)).toBeNull()
  })
})

describe('tweetUrl', () => {
  it('accepts post links on twitter.com and x.com', () => {
    expect(tweetUrl('https://twitter.com/CryptoKaijuIO/status/1234567890123456789')).toBe('https://twitter.com/CryptoKaijuIO/status/1234567890123456789')
    expect(tweetUrl('https://x.com/CryptoKaijuIO/status/1234567890123456789?s=20')).toBe('https://twitter.com/CryptoKaijuIO/status/1234567890123456789')
  })

  it.each([
    'https://twitter.com/CryptoKaijuIO',
    'https://twitter.com/a/status/12"></a><script>alert(1)</script>',
    'https://evil.example/CryptoKaijuIO/status/123',
    'https://twitter.com.evil.example/a/status/123',
    'javascript:alert(1)',
    '"></a></blockquote><script>alert(1)</script>',
  ])('refuses %j', value => {
    expect(tweetUrl(value)).toBeNull()
  })
})

describe('instagramEmbedUrl', () => {
  it('accepts post and reel links', () => {
    expect(instagramEmbedUrl('https://www.instagram.com/p/CxYz_12-ab/')).toBe('https://www.instagram.com/p/CxYz_12-ab/embed')
    expect(instagramEmbedUrl('https://instagram.com/reel/CxYz_12-ab')).toBe('https://www.instagram.com/reel/CxYz_12-ab/embed')
  })

  it.each(['https://evil.example/p/abc/', 'https://www.instagram.com/cryptokaiju/', 'javascript:alert(1)', 'https://www.instagram.com/p/a/../../x'])(
    'refuses %j',
    value => {
      expect(instagramEmbedUrl(value)).toBeNull()
    }
  )
})

describe('contentfulFileUrl', () => {
  it('accepts files on Contentful hosts only', () => {
    expect(contentfulFileUrl('//images.ctfassets.net/space/id/file.png')).toBe('https://images.ctfassets.net/space/id/file.png')
    expect(contentfulFileUrl('https://assets.ctfassets.net/space/id/file.pdf')).toBe('https://assets.ctfassets.net/space/id/file.pdf')
    expect(contentfulFileUrl('//evil.example/file.png')).toBeNull()
    expect(contentfulFileUrl('//ctfassets.net.evil.example/file.png')).toBeNull()
    expect(contentfulFileUrl('javascript:alert(1)')).toBeNull()
    expect(contentfulFileUrl(undefined)).toBeNull()
  })
})

describe('jsonForScript', () => {
  it('cannot be used to close the script element', () => {
    const out = jsonForScript({ headline: '</script><script>alert(1)</script>', note: 'a & b', sep: '\u2028' })
    expect(out).not.toContain('<')
    expect(out).not.toContain('>')
    expect(out).not.toContain('\u2028')
    expect(JSON.parse(out)).toEqual({ headline: '</script><script>alert(1)</script>', note: 'a & b', sep: '\u2028' })
  })
})
