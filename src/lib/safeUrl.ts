// src/lib/safeUrl.ts
// Checks for URLs that come from the CMS before they are used as a link, an
// iframe source or an embed. Anything that does not pass is not rendered as a
// URL at all. Pure functions, unit tested.

export interface SafeLink {
  href: string
  /** True for another website; false for a page on this site. */
  external: boolean
}

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

function parseHttpUrl(raw: unknown, allowHttp = false): URL | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value || value.length > 2048 || CONTROL_CHARACTERS.test(value)) return null
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) return null
  if (url.username || url.password) return null
  return url
}

function hostIs(url: URL, hosts: readonly string[]): boolean {
  return hosts.includes(url.hostname.toLowerCase())
}

/**
 * A link written by an editor. Allowed: http(s) links to other sites, mailto
 * links, and paths on this site ("/blog/post", "#section"). Everything else,
 * including javascript: and data: URLs, returns null.
 */
export function safeLink(raw: unknown): SafeLink | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value || value.length > 2048 || CONTROL_CHARACTERS.test(value)) return null

  // A path on this site. "//host" and "/\host" would leave the site.
  if (/^\/(?![/\\])/.test(value) || value.startsWith('#')) {
    return value.includes('\\') ? null : { href: value, external: false }
  }

  if (/^mailto:[^\s<>"']+@[^\s<>"']+$/i.test(value)) return { href: value, external: true }

  const url = parseHttpUrl(value, true)
  return url ? { href: url.href, external: true } : null
}

const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com']
const VIMEO_HOSTS = ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']
const X_HOSTS = ['twitter.com', 'www.twitter.com', 'mobile.twitter.com', 'x.com', 'www.x.com']
const INSTAGRAM_HOSTS = ['instagram.com', 'www.instagram.com']

function youTubeId(url: URL): string | null {
  const path = url.pathname.split('/').filter(Boolean)
  let id: string | null | undefined
  if (url.hostname.toLowerCase() === 'youtu.be') id = path[0]
  else if (path[0] === 'watch') id = url.searchParams.get('v')
  else if (['embed', 'shorts', 'live', 'v'].includes(path[0])) id = path[1]
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
}

/**
 * The player address for a YouTube or Vimeo link, built from the video ID
 * only, or null if the link is not one of theirs. YouTube uses the no-cookie
 * player, which sets nothing until the visitor presses play.
 */
export function videoEmbedUrl(raw: unknown, autoplay = false): string | null {
  const url = parseHttpUrl(raw)
  if (!url) return null
  const suffix = autoplay ? '?autoplay=1' : ''

  if (hostIs(url, YOUTUBE_HOSTS)) {
    const id = youTubeId(url)
    return id ? `https://www.youtube-nocookie.com/embed/${id}${suffix}` : null
  }

  if (hostIs(url, VIMEO_HOSTS)) {
    const id = url.pathname.split('/').filter(Boolean).find(part => /^\d{1,12}$/.test(part))
    return id ? `https://player.vimeo.com/video/${id}${suffix}` : null
  }

  return null
}

/** The canonical address of a post on X (Twitter), or null if the link is not one. */
export function tweetUrl(raw: unknown): string | null {
  const url = parseHttpUrl(raw)
  if (!url || !hostIs(url, X_HOSTS)) return null
  const match = url.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{1,25})\/?$/)
  return match ? `https://twitter.com/${match[1]}/status/${match[2]}` : null
}

/** The embed address of an Instagram post or reel, or null if the link is not one. */
export function instagramEmbedUrl(raw: unknown): string | null {
  const url = parseHttpUrl(raw)
  if (!url || !hostIs(url, INSTAGRAM_HOSTS)) return null
  const match = url.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]{1,40})\/?(?:embed\/?)?$/)
  return match ? `https://www.instagram.com/${match[1]}/${match[2]}/embed` : null
}

/**
 * A file served by Contentful (its API gives "//images.ctfassets.net/..."),
 * as an https URL, or null if it points anywhere else.
 */
export function contentfulFileUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const url = parseHttpUrl(raw.startsWith('//') ? `https:${raw}` : raw)
  if (!url) return null
  const host = url.hostname.toLowerCase()
  return host === 'ctfassets.net' || host.endsWith('.ctfassets.net') ? url.href : null
}

/** JSON for a <script type="application/ld+json"> block. "<" is escaped so text cannot close the script element. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
