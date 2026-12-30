// src/lib/services/BlockchainCryptoKaijuService.ts
// Kaiju lookups for the browser: by token ID, by NFC ID and by wallet.
//
// The contract is the source of truth. It is read through Multicall3 in one
// request, which reports for each call whether the contract accepted it, so
// "this Kaiju does not exist" and "the chain could not be reached" are never
// confused (see src/lib/kaijuLookup.ts). Names, artwork and traits come from
// the token's metadata file on IPFS; OpenSea is only asked when that file
// cannot be read.
import { ethereum } from 'thirdweb/chains'
import { eth_call, getRpcClient } from 'thirdweb/rpc'
import { thirdwebClient } from '@/lib/thirdweb'
import { ErrorFactory, ErrorHandler } from '@/lib/utils/errorHandling'
import { KAIJU_NFT_ADDRESS, MULTICALL3_ADDRESS, classifyQuery, decodeAggregate3, encodeAggregate3 } from '@/lib/kaijuAbi'
import {
  ChainUnavailableError,
  mapPool,
  readToken,
  readTokenByNfc,
  readTokensOfOwner,
  withTimeout,
  type CallMany,
  type ChainToken,
} from '@/lib/kaijuLookup'
import { LookupCache, type CacheStorage } from '@/lib/lookupCache'
import { ipfsProxyPath } from '@/lib/ipfsUrl'

export interface KaijuNFT {
  tokenId: string
  nfcId?: string
  owner: string
  tokenURI: string
  birthDate?: number
  batch?: string
  ipfsData?: {
    name: string
    description: string
    image: string
    attributes: {
      [key: string]: any
    }
  }
}

export interface OpenSeaAsset {
  identifier: string
  name: string
  description: string
  image_url: string
  display_image_url: string
  opensea_url: string
  traits: Array<{
    trait_type: string
    value: any
  }>
  rarity?: {
    rank: number
    score: number
  }
}

export interface SearchResult {
  nft: KaijuNFT
  openSeaData: OpenSeaAsset | null
}

type Metadata = NonNullable<KaijuNFT['ipfsData']>

const PRIMARY_IPFS_GATEWAY = 'https://cryptokaiju.mypinata.cloud/ipfs'
const FALLBACK_IPFS_GATEWAYS = ['https://gateway.pinata.cloud/ipfs', 'https://ipfs.io/ipfs']

const TIMEOUT_MS = { chain: 8_000, ipfsPrimary: 5_000, ipfsFallback: 8_000, openSea: 10_000 }
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const KEEP_MS = {
  token: 5 * MINUTE,
  wallet: 5 * MINUTE,
  metadataPrimary: 24 * HOUR,
  metadataFallback: 6 * HOUR,
  metadataProxy: HOUR,
  openSea: HOUR,
}
/** Metadata files fetched at the same time when loading a wallet's collection. */
const METADATA_CONCURRENCY = 6

/** The browser's storage, or null on the server or where storage is switched off. */
function browserCacheStorage(): CacheStorage | null {
  if (typeof window === 'undefined') return null
  try {
    const storage = window.localStorage
    // Written by earlier versions of the site in a format this one does not read.
    storage.removeItem('kaiju_simple_cache')
    return storage
  } catch {
    return null
  }
}

function parseMetadata(raw: unknown): Metadata | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const source = raw as Record<string, unknown>
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  if (!text(source.name) && !text(source.image)) return null
  return {
    name: text(source.name),
    description: text(source.description),
    image: text(source.image),
    attributes: source.attributes && typeof source.attributes === 'object' ? (source.attributes as Metadata['attributes']) : {},
  }
}

/** The traits of a token as a flat list, whichever shape its metadata uses. */
function traitsOf(attributes: unknown): Array<{ trait_type: string; value: unknown }> {
  if (Array.isArray(attributes)) {
    return attributes.filter(item => item && typeof item === 'object' && typeof item.trait_type === 'string')
  }
  if (attributes && typeof attributes === 'object') {
    return Object.entries(attributes).map(([trait_type, value]) => ({ trait_type, value }))
  }
  return []
}

class BlockchainCryptoKaijuService {
  private readonly cache = new LookupCache({ storage: browserCacheStorage() })
  private readonly pending = new Map<string, Promise<unknown>>()
  private rpc: ReturnType<typeof getRpcClient> | null = null

  /** One request to the chain for any number of read calls. Bounded in time. */
  private readonly callMany: CallMany = async calls => {
    this.rpc ??= getRpcClient({ client: thirdwebClient, chain: ethereum })
    const answer = await withTimeout(
      eth_call(this.rpc, {
        to: MULTICALL3_ADDRESS,
        data: encodeAggregate3(KAIJU_NFT_ADDRESS, calls) as `0x${string}`,
      }),
      TIMEOUT_MS.chain,
      'The blockchain request'
    )
    const answers = typeof answer === 'string' ? decodeAggregate3(answer, calls.length) : null
    if (!answers) throw new ChainUnavailableError('Unexpected answer from the chain')
    return answers
  }

  /** Requests for the same thing made at the same time share one answer. */
  private once<T>(key: string, run: () => Promise<T>): Promise<T> {
    const running = this.pending.get(key) as Promise<T> | undefined
    if (running) return running
    const promise = run().finally(() => this.pending.delete(key))
    this.pending.set(key, promise)
    return promise
  }

  /* ---------------------------- metadata ---------------------------- */

  private async fetchJson(url: string, timeoutMs: number): Promise<unknown> {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) throw new Error(`${response.status} from ${new URL(url, 'https://cryptokaiju.io').host}`)
    return response.json()
  }

  /** The token's metadata file, or null when no source has it right now. */
  private fetchMetadata(tokenURI: string): Promise<Metadata | null> {
    const cacheKey = `metadata:${tokenURI}`
    const cached = this.cache.get<Metadata>(cacheKey)
    if (cached) return Promise.resolve(cached)

    return this.once(cacheKey, async () => {
      const proxyPath = ipfsProxyPath(tokenURI)
      const sources: Array<{ url: string; timeoutMs: number; keepMs: number }> = []
      if (proxyPath) {
        const path = proxyPath.slice('/api/ipfs/'.length, -1)
        sources.push({ url: `${PRIMARY_IPFS_GATEWAY}/${path}`, timeoutMs: TIMEOUT_MS.ipfsPrimary, keepMs: KEEP_MS.metadataPrimary })
        for (const gateway of FALLBACK_IPFS_GATEWAYS) {
          sources.push({ url: `${gateway}/${path}`, timeoutMs: TIMEOUT_MS.ipfsFallback, keepMs: KEEP_MS.metadataFallback })
        }
        // Last: this site's own proxy.
        sources.push({ url: proxyPath, timeoutMs: TIMEOUT_MS.openSea, keepMs: KEEP_MS.metadataProxy })
      } else if (/^https:\/\//i.test(tokenURI)) {
        sources.push({ url: tokenURI, timeoutMs: TIMEOUT_MS.ipfsPrimary, keepMs: KEEP_MS.metadataFallback })
      }

      for (const source of sources) {
        try {
          const metadata = parseMetadata(await this.fetchJson(source.url, source.timeoutMs))
          if (metadata) {
            this.cache.set(cacheKey, metadata, source.keepMs)
            return metadata
          }
        } catch {
          // try the next source
        }
      }
      return null
    })
  }

  /** OpenSea's record of a token. Only used when the metadata file cannot be read. */
  private fetchOpenSea(tokenId: string): Promise<OpenSeaAsset | null> {
    const cacheKey = `opensea:${tokenId}`
    const cached = this.cache.get<OpenSeaAsset>(cacheKey)
    if (cached) return Promise.resolve(cached)

    return this.once(cacheKey, async () => {
      try {
        const data = (await this.fetchJson(
          `/api/opensea/chain/ethereum/contract/${KAIJU_NFT_ADDRESS}/nfts/${tokenId}`,
          TIMEOUT_MS.openSea
        )) as { nft?: Record<string, any> } | null
        const nft = data?.nft
        if (!nft) return null
        const asset: OpenSeaAsset = {
          identifier: nft.identifier || tokenId,
          name: nft.name || '',
          description: nft.description || '',
          image_url: nft.image_url || '',
          display_image_url: nft.display_image_url || nft.image_url || '',
          opensea_url: nft.opensea_url || `https://opensea.io/assets/ethereum/${KAIJU_NFT_ADDRESS}/${tokenId}`,
          traits: Array.isArray(nft.traits) ? nft.traits : [],
          rarity: nft.rarity,
        }
        this.cache.set(cacheKey, asset, KEEP_MS.openSea)
        return asset
      } catch {
        return null
      }
    })
  }

  /** Adds the name, artwork and traits to what the contract says about a token. */
  private async describe(token: ChainToken, askOpenSea: boolean): Promise<SearchResult> {
    const nft: KaijuNFT = {
      tokenId: token.tokenId,
      nfcId: token.nfcId || undefined,
      owner: token.owner,
      tokenURI: token.tokenURI,
      birthDate: token.birthDate || undefined,
    }

    let openSeaData: OpenSeaAsset | null = null
    const metadata = token.tokenURI ? await this.fetchMetadata(token.tokenURI) : null
    if (metadata) {
      nft.ipfsData = metadata
    } else if (askOpenSea) {
      openSeaData = await this.fetchOpenSea(token.tokenId)
      if (openSeaData && (openSeaData.name || openSeaData.display_image_url)) {
        nft.ipfsData = {
          name: openSeaData.name,
          description: openSeaData.description,
          image: openSeaData.display_image_url || openSeaData.image_url,
          attributes: Object.fromEntries(
            openSeaData.traits
              .filter(trait => trait.trait_type && trait.value !== undefined)
              .map(trait => [String(trait.trait_type).toLowerCase(), trait.value])
          ),
        }
      }
    }

    const batch = traitsOf(nft.ipfsData?.attributes).find(trait => trait.trait_type.toLowerCase() === 'batch')?.value
    if (batch !== undefined && batch !== null && String(batch).trim()) nft.batch = String(batch).trim()

    return { nft, openSeaData }
  }

  /* ----------------------------- lookups ----------------------------- */

  private chainToken(tokenId: string): Promise<ChainToken | null> {
    const cacheKey = `token:${tokenId}`
    const cached = this.cache.get<ChainToken>(cacheKey)
    if (cached) return Promise.resolve(cached)
    return this.once(cacheKey, async () => {
      const token = await readToken(this.callMany, tokenId)
      // "Does not exist" is not remembered: the token may be minted a minute later.
      if (token) this.cache.set(cacheKey, token, KEEP_MS.token)
      return token
    })
  }

  /**
   * A Kaiju by token ID. Throws a NOT_FOUND error when the contract has no
   * such token, and a retryable NETWORK error when the chain cannot be read.
   */
  async getByTokenId(tokenId: string): Promise<SearchResult> {
    try {
      const id = String(tokenId ?? '').trim()
      const token = await this.chainToken(id)
      if (!token) throw ErrorFactory.nftNotFound(id)
      return await this.describe(token, true)
    } catch (error) {
      throw ErrorHandler.normalize(error, { tokenId, action: 'getByTokenId' })
    }
  }

  /** A Kaiju by the ID of its NFC chip. Errors as for getByTokenId. */
  async getByNFCId(nfcId: string): Promise<SearchResult> {
    try {
      const id = String(nfcId ?? '')
      const token = await this.once(`nfc:${id}`, () => readTokenByNfc(this.callMany, id))
      if (!token) throw ErrorFactory.nfcNotFound(id.trim())
      this.cache.set(`token:${token.tokenId}`, token, KEEP_MS.token)
      return await this.describe(token, true)
    } catch (error) {
      throw ErrorHandler.normalize(error, { nfcId, action: 'getByNFCId' })
    }
  }

  /** Whatever was typed into a search box: a token ID or an NFC ID. */
  async searchTokens(query: string): Promise<SearchResult[]> {
    const parsed = classifyQuery(String(query ?? ''))
    if (parsed.kind === 'token') return [await this.getByTokenId(parsed.tokenId)]
    if (parsed.kind === 'nfc') return [await this.getByNFCId(parsed.nfcId)]
    throw ErrorFactory.validationError('query', query)
  }

  /**
   * Every Kaiju a wallet owns. The list comes from the contract, so it is
   * complete however many other NFTs the wallet holds. A Kaiju whose metadata
   * file cannot be read is still listed, with its token ID only.
   */
  async getTokensForAddress(address: string): Promise<KaijuNFT[]> {
    const cacheKey = `wallet:${String(address ?? '').trim().toLowerCase()}`
    const cached = this.cache.get<KaijuNFT[]>(cacheKey)
    if (cached) return cached

    try {
      return await this.once(cacheKey, async () => {
        const tokens = await readTokensOfOwner(this.callMany, String(address ?? ''))
        const kaijus = await mapPool(tokens, METADATA_CONCURRENCY, async token => (await this.describe(token, false)).nft)
        this.cache.set(cacheKey, kaijus, KEEP_MS.wallet)
        return kaijus
      })
    } catch (error) {
      throw ErrorHandler.normalize(error, { action: 'getTokensForAddress' })
    }
  }

  clearCache(): void {
    this.cache.clear()
    this.pending.clear()
  }
}

// Export singleton
const blockchainCryptoKaijuService = new BlockchainCryptoKaijuService()
export default blockchainCryptoKaijuService
