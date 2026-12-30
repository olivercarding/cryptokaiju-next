// src/lib/server/proxyRules.ts
// Rules for what the OpenSea and IPFS proxy routes will forward. Pure
// functions so they can be unit tested.

const KAIJU_NFT_ADDRESS = '0x102c527714ab7e652630cac7a30abb482b041fd0'
const COLLECTION_SLUG = 'cryptokaiju'

const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const TOKEN_ID = /^[0-9]{1,10}$/
const CURSOR = /^[A-Za-z0-9+/=_-]{1,512}$/

/**
 * Returns the upstream OpenSea path for a request the site itself makes, or
 * null for anything else. Only three read endpoints are forwarded.
 */
export function resolveOpenSeaPath(segments: string[]): string | null {
  const s = segments.map(part => part.trim())

  // collections/cryptokaiju
  if (s.length === 2 && s[0] === 'collections' && s[1] === COLLECTION_SLUG) {
    return `collections/${COLLECTION_SLUG}`
  }

  if (s.length === 6 && s[0] === 'chain' && s[1] === 'ethereum') {
    // chain/ethereum/contract/<kaiju contract>/nfts/<tokenId>
    if (s[2] === 'contract' && s[3].toLowerCase() === KAIJU_NFT_ADDRESS && s[4] === 'nfts' && TOKEN_ID.test(s[5])) {
      return `chain/ethereum/contract/${KAIJU_NFT_ADDRESS}/nfts/${s[5]}`
    }
  }

  if (s.length === 5 && s[0] === 'chain' && s[1] === 'ethereum') {
    // chain/ethereum/account/<wallet>/nfts
    if (s[2] === 'account' && ADDRESS.test(s[3]) && s[4] === 'nfts') {
      return `chain/ethereum/account/${s[3].toLowerCase()}/nfts`
    }
  }

  return null
}

/** Query parameters forwarded to OpenSea: a bounded page size and a cursor. */
export function resolveOpenSeaQuery(params: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams()

  const limit = params.get('limit')
  if (limit !== null) {
    const n = Number.parseInt(limit, 10)
    out.set('limit', String(Number.isFinite(n) && n >= 1 ? Math.min(n, 100) : 50))
  }

  const next = params.get('next')
  if (next !== null && CURSOR.test(next)) out.set('next', next)

  return out
}

// CIDv0 (Qm..., base58) or CIDv1 (b..., base32).
const CID_V0 = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/
const CID_V1 = /^b[a-z2-7]{20,100}$/
const PATH_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const MAX_IPFS_DEPTH = 4

/** Returns a normalised IPFS path (CID plus optional file path) or null. */
export function resolveIpfsPath(segments: string[]): string | null {
  if (segments.length === 0 || segments.length > MAX_IPFS_DEPTH) return null
  const [cid, ...rest] = segments
  if (!CID_V0.test(cid) && !CID_V1.test(cid)) return null
  for (const segment of rest) {
    if (!PATH_SEGMENT.test(segment) || segment.includes('..')) return null
  }
  return [cid, ...rest].join('/')
}

export type IpfsContentKind = 'image' | 'svg' | 'json' | 'unknown'

/** Classifies an upstream content type into what the proxy is willing to serve. */
export function classifyIpfsContentType(contentType: string | null): IpfsContentKind {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase()
  if (type === 'image/svg+xml') return 'svg'
  if (['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'].includes(type)) return 'image'
  if (type === 'application/json') return 'json'
  return 'unknown'
}
