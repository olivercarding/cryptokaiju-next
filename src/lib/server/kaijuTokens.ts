// src/lib/server/kaijuTokens.ts
// Reads a Kaiju token, and the list of tokens that exist, from the chain and
// IPFS on the server, so token pages can be rendered with their real content
// and a missing token can be told apart from an outage.
// Server only: do not import from client components.

import {
  ethCallMany,
  fetchCacheInit,
  isFrameworkSignal,
  RpcUnavailableError,
  type RpcCacheMode,
  type RpcFetch,
} from './ethRpc'
import { resolveIpfsPath } from './proxyRules'
import {
  KAIJU_NFT_ADDRESS,
  SELECTOR_OWNER_OF,
  SELECTOR_TOKEN_BY_INDEX,
  SELECTOR_TOKEN_DETAILS,
  SELECTOR_TOTAL_SUPPLY,
  decodeTokenDetails,
  displayNfcId,
  isValidTokenId,
  word,
} from '@/lib/kaijuAbi'

export { KAIJU_NFT_ADDRESS, decodeTokenDetails, displayNfcId, isValidTokenId }

const IPFS_GATEWAYS = [
  'https://cryptokaiju.mypinata.cloud/ipfs/',
  'https://gateway.pinata.cloud/ipfs/',
  'https://ipfs.io/ipfs/',
]
const METADATA_TIMEOUT_MS = 8000
const METADATA_MAX_BYTES = 200_000
const MAX_TOKENS_LISTED = 20_000

export interface KaijuTrait {
  trait_type: string
  value: string
}

export interface KaijuMetadata {
  name: string
  description: string
  image: string
  /** Kept in the shape the token's metadata file uses. */
  attributes: Record<string, unknown> | unknown[]
}

export interface KaijuToken {
  tokenId: string
  nfcId: string
  owner: string
  tokenURI: string
  birthDate: number
  batch?: string
  /** Null when the token has no metadata file or it could not be read. */
  metadata: KaijuMetadata | null
}

export type KaijuLookup = { status: 'found'; token: KaijuToken } | { status: 'not_found' }

/** The IPFS path of a token URI, or null when it is not an IPFS address. */
export function ipfsPathOf(uri: string): string | null {
  const trimmed = uri.trim()
  if (!trimmed) return null
  let path: string
  if (trimmed.includes('/ipfs/')) path = trimmed.split('/ipfs/')[1].split(/[?#]/)[0]
  else if (trimmed.startsWith('ipfs://')) path = trimmed.slice('ipfs://'.length).replace(/^ipfs\//, '')
  else if (/^https?:/i.test(trimmed)) return null
  else path = trimmed
  return resolveIpfsPath(path.split('/').filter(Boolean))
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

function parseMetadata(raw: unknown): KaijuMetadata | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const source = raw as Record<string, unknown>
  const name = text(source.name, 200)
  if (!name) return null
  const attributes = source.attributes
  return {
    name,
    description: text(source.description, 5000),
    image: text(source.image, 500),
    attributes: attributes && typeof attributes === 'object' ? (attributes as KaijuMetadata['attributes']) : {},
  }
}

/** Reads a token's metadata file from IPFS. Null when no gateway has it. */
export async function fetchKaijuMetadata(
  tokenURI: string,
  fetchImpl: RpcFetch = fetch,
  cacheMode?: RpcCacheMode
): Promise<KaijuMetadata | null> {
  const path = ipfsPathOf(tokenURI)
  if (!path) return null

  for (const gateway of IPFS_GATEWAYS) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), METADATA_TIMEOUT_MS)
    try {
      const response = await fetchImpl(gateway + path, {
        headers: { accept: 'application/json' },
        signal: controller.signal,
        ...fetchCacheInit(cacheMode),
      })
      if (!response.ok) continue
      const body = await response.text()
      if (body.length > METADATA_MAX_BYTES) continue
      const metadata = parseMetadata(JSON.parse(body))
      if (metadata) return metadata
    } catch (error) {
      if (isFrameworkSignal(error)) throw error
      // otherwise try the next gateway
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

/** The traits of a token as a flat list, whichever shape its file uses. */
export function traitsOf(metadata: KaijuMetadata | null): KaijuTrait[] {
  if (!metadata) return []
  const traits: KaijuTrait[] = []
  const add = (type: unknown, value: unknown) => {
    if (typeof type !== 'string' || !type || value === undefined || value === null || value === '') return
    if (typeof value === 'object') return
    traits.push({ trait_type: type, value: String(value) })
  }
  if (Array.isArray(metadata.attributes)) {
    for (const item of metadata.attributes) {
      if (item && typeof item === 'object') add((item as Record<string, unknown>).trait_type, (item as Record<string, unknown>).value)
    }
  } else {
    for (const [key, value] of Object.entries(metadata.attributes)) add(key, value)
  }
  return traits
}

/**
 * Looks a token up on-chain. `not_found` means the contract says it does not
 * exist (never minted, or burned). Throws RpcUnavailableError when the chain
 * could not be read, so an outage is never reported as a missing token.
 */
export async function lookupKaijuToken(
  tokenId: string,
  fetchImpl: RpcFetch = fetch,
  cacheMode?: RpcCacheMode
): Promise<KaijuLookup> {
  if (!isValidTokenId(tokenId)) return { status: 'not_found' }
  const id = word(BigInt(tokenId))
  const [ownerHex, detailsHex] = await ethCallMany(
    KAIJU_NFT_ADDRESS,
    [SELECTOR_OWNER_OF + id, SELECTOR_TOKEN_DETAILS + id],
    fetchImpl,
    cacheMode
  )
  if (!ownerHex || ownerHex.length < 66 || /^0x0*$/.test(ownerHex)) return { status: 'not_found' }

  const details = detailsHex ? decodeTokenDetails(detailsHex) : null
  if (!details) throw new RpcUnavailableError('Token details could not be read')

  const metadata = await fetchKaijuMetadata(details.tokenURI, fetchImpl, cacheMode)
  const batch = traitsOf(metadata).find(trait => trait.trait_type.toLowerCase() === 'batch')?.value.trim()

  return {
    status: 'found',
    token: {
      tokenId: details.tokenId.toString(),
      nfcId: displayNfcId(details.nfcId),
      owner: '0x' + ownerHex.slice(-40),
      tokenURI: details.tokenURI,
      birthDate: Number(details.birthDate),
      ...(batch ? { batch } : {}),
      metadata,
    },
  }
}

/** Every token ID that currently exists, in ascending order. */
export async function listKaijuTokenIds(fetchImpl: RpcFetch = fetch, cacheMode?: RpcCacheMode): Promise<string[]> {
  const [supplyHex] = await ethCallMany(KAIJU_NFT_ADDRESS, [SELECTOR_TOTAL_SUPPLY], fetchImpl, cacheMode)
  if (!supplyHex || supplyHex.length < 66) throw new RpcUnavailableError('Total supply could not be read')
  const supply = Math.min(Number(BigInt(supplyHex)), MAX_TOKENS_LISTED)

  const calls = Array.from({ length: supply }, (_, index) => SELECTOR_TOKEN_BY_INDEX + word(index))
  const answers = await ethCallMany(KAIJU_NFT_ADDRESS, calls, fetchImpl, cacheMode)
  // A failed entry means a token was burned between the two reads: skip it.
  const ids = answers.filter((answer): answer is string => !!answer && answer.length >= 66).map(answer => BigInt(answer))
  return [...new Set(ids)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).map(String)
}
