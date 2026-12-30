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

export const KAIJU_NFT_ADDRESS = '0x102c527714ab7e652630cac7a30abb482b041fd0'

const SELECTOR_OWNER_OF = '0x6352211e' // ownerOf(uint256)
const SELECTOR_TOKEN_DETAILS = '0xfc314e31' // tokenDetails(uint256)
const SELECTOR_TOKEN_BY_INDEX = '0x4f6ccce7' // tokenByIndex(uint256)
const SELECTOR_TOTAL_SUPPLY = '0x18160ddd' // totalSupply()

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

/** Token IDs are plain non-negative whole numbers without leading zeros. */
export function isValidTokenId(value: string): boolean {
  return /^(0|[1-9]\d{0,6})$/.test(value)
}

const word = (value: bigint | number) => BigInt(value).toString(16).padStart(64, '0')

/** Decodes the (uint256, bytes32, string, uint256) answer of tokenDetails. */
export function decodeTokenDetails(hex: string): { tokenId: bigint; nfcId: string; tokenURI: string; birthDate: bigint } | null {
  const data = hex.replace(/^0x/, '')
  if (data.length < 64 * 5 || !/^[0-9a-fA-F]*$/.test(data)) return null
  const at = (index: number) => data.slice(index * 64, index * 64 + 64)
  const offset = Number(BigInt('0x' + at(2))) * 2
  if (offset + 64 > data.length) return null
  const length = Number(BigInt('0x' + data.slice(offset, offset + 64)))
  const start = offset + 64
  if (length > 2000 || start + length * 2 > data.length) return null
  return {
    tokenId: BigInt('0x' + at(0)),
    nfcId: '0x' + at(1).toLowerCase(),
    tokenURI: Buffer.from(data.slice(start, start + length * 2), 'hex').toString('utf8'),
    birthDate: BigInt('0x' + at(3)),
  }
}

/**
 * The NFC ID as shown on the site: the code printed on the tag when the
 * contract stores it as text, otherwise the stored bytes as hex.
 */
export function displayNfcId(bytes32: string): string {
  const hex = bytes32.replace(/^0x/, '')
  if (!hex || /^0*$/.test(hex)) return ''
  let ascii = ''
  for (let i = 0; i < hex.length; i += 2) {
    const code = parseInt(hex.slice(i, i + 2), 16)
    if (code === 0) break
    ascii += String.fromCharCode(code)
  }
  if (ascii.length >= 8 && /^[0-9A-F]+$/.test(ascii)) return ascii
  return hex.replace(/0+$/, '').toUpperCase()
}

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
