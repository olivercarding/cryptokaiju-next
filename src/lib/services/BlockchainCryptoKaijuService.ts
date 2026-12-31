// src/lib/services/BlockchainCryptoKaijuService.ts
// Kaiju lookups for the browser: by token ID, by NFC ID and by wallet.
//
// The contract is the source of truth. It is read through Multicall3 in one
// request, which reports for each call whether the contract accepted it, so
// "this Kaiju does not exist" and "the chain could not be reached" are never
// confused (see src/lib/kaijuLookup.ts). Names, artwork and traits come from
// the token's metadata file on IPFS; OpenSea is only asked when that file
// cannot be read.
import { readCalls } from '@/lib/chainRead'
import { ErrorFactory, ErrorHandler } from '@/lib/utils/errorHandling'
import { KAIJU_NFT_ADDRESS, classifyQuery } from '@/lib/kaijuAbi'
import {
  mapPool,
  readToken,
  readTokenByNfc,
  readTokensOfOwner,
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

// The project's gateway answers in under a second when it has a file, and
// takes about ten seconds to say it does not. So it gets a short wait, and
// this site's proxy (which asks the other gateways from the server) is
// started alongside it when it is slow, instead of after it has given up.
const TIMEOUT_MS = { ipfsPrimary: 4_000, ipfsProxy: 11_000, otherHost: 5_000, openSea: 10_000 }
/** How long the project's gateway may take before the proxy is asked as well. */
const PROXY_HEAD_START_MS = 1_200
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const KEEP_MS = {
  token: 5 * MINUTE,
  wallet: 5 * MINUTE,
  metadataPrimary: 24 * HOUR,
  metadataFallback: 6 * HOUR,
  metadataProxy: HOUR,
  // A file no source could serve is not asked for again for a while, so a
  // reload does not wait on it a second time.
  metadataMissing: 10 * MINUTE,
  openSea: HOUR,
}
/** Metadata files fetched at the same time when loading a wallet's collection. */
const METADATA_CONCURRENCY = 6
/** Progress reports while a collection loads are grouped, at most one per this long. */
const PROGRESS_EVERY_MS = 120

/** A wallet's collection while its details are still arriving. */
export interface WalletProgress {
  /** Every Kaiju the wallet owns, in token order. Details are filled in as they load. */
  kaijus: KaijuNFT[]
  /** Token IDs whose name and artwork are still being fetched. */
  loadingDetails: string[]
}

type ProgressListener = (progress: WalletProgress) => void

interface MetadataSource {
  url: string
  timeoutMs: number
  /** How long this source has to answer before the next one is asked too. */
  headStartMs: number
  /** How long an answer from this source is remembered. */
  keepMs: number
}

interface WalletLoad {
  listeners: Set<ProgressListener>
  /** The latest state, for a listener that joins part-way through. */
  latest: WalletProgress | null
}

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
  /** Collections being loaded right now, and who is watching each. */
  private readonly walletLoads = new Map<string, WalletLoad>()

  /**
   * One request for any number of read calls. It goes to this site's own
   * endpoint first and to the wallet provider second, each bounded in time.
   */
  private readonly callMany: CallMany = calls => readCalls('kaiju', calls)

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
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal })
      if (!response.ok) throw new Error(`${response.status} from ${new URL(url, 'https://cryptokaiju.io').host}`)
      return await response.json()
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * The first of `sources` to return a usable metadata file. A later source is
   * started when the one before it fails, or has not answered within its head
   * start. Null when none has the file.
   */
  private firstMetadata(sources: MetadataSource[]): Promise<{ metadata: Metadata; keepMs: number } | null> {
    return new Promise(resolve => {
      let settled = false
      let started = 0
      let finished = 0
      const timers: Array<ReturnType<typeof setTimeout>> = []

      const finish = (result: { metadata: Metadata; keepMs: number } | null) => {
        if (settled) return
        settled = true
        timers.forEach(clearTimeout)
        resolve(result)
      }
      const startNext = () => {
        if (settled || started >= sources.length) return
        const source = sources[started++]
        const following = sources[started]
        if (following) timers.push(setTimeout(startNext, source.headStartMs))
        this.fetchJson(source.url, source.timeoutMs)
          .then(parseMetadata)
          .catch(() => null)
          .then(metadata => {
            finished++
            if (metadata) finish({ metadata, keepMs: source.keepMs })
            else if (finished === sources.length) finish(null)
            else startNext()
          })
      }
      if (sources.length === 0) finish(null)
      else startNext()
    })
  }

  /** The token's metadata file, or null when no source has it right now. */
  private fetchMetadata(tokenURI: string): Promise<Metadata | null> {
    const cacheKey = `metadata:${tokenURI}`
    const cached = this.cache.get<Metadata>(cacheKey)
    if (cached) return Promise.resolve(cached)
    const missingKey = `metadata-missing:${tokenURI}`
    if (this.cache.get<boolean>(missingKey)) return Promise.resolve(null)

    return this.once(cacheKey, async () => {
      const proxyPath = ipfsProxyPath(tokenURI)
      const sources: MetadataSource[] = []
      if (proxyPath) {
        const path = proxyPath.slice('/api/ipfs/'.length, -1)
        sources.push({
          url: `${PRIMARY_IPFS_GATEWAY}/${path}`,
          timeoutMs: TIMEOUT_MS.ipfsPrimary,
          headStartMs: PROXY_HEAD_START_MS,
          keepMs: KEEP_MS.metadataPrimary,
        })
        // This site's proxy asks the other gateways from the server.
        sources.push({ url: proxyPath, timeoutMs: TIMEOUT_MS.ipfsProxy, headStartMs: 0, keepMs: KEEP_MS.metadataProxy })
      } else if (/^https:\/\//i.test(tokenURI)) {
        sources.push({ url: tokenURI, timeoutMs: TIMEOUT_MS.otherHost, headStartMs: 0, keepMs: KEEP_MS.metadataFallback })
      }

      const found = await this.firstMetadata(sources)
      if (!found) {
        this.cache.set(missingKey, true, KEEP_MS.metadataMissing)
        return null
      }
      this.cache.set(cacheKey, found.metadata, found.keepMs)
      return found.metadata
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

  /** What the contract says about a token, with no name or artwork yet. */
  private bare(token: ChainToken): KaijuNFT {
    return {
      tokenId: token.tokenId,
      nfcId: token.nfcId || undefined,
      owner: token.owner,
      tokenURI: token.tokenURI,
      birthDate: token.birthDate || undefined,
    }
  }

  /** Adds the name, artwork and traits to what the contract says about a token. */
  private async describe(token: ChainToken, askOpenSea: boolean): Promise<SearchResult> {
    const nft = this.bare(token)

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
   *
   * `onProgress` is called as soon as the contract has answered, with every
   * Kaiju listed by token ID, and again as names and artwork arrive, so a
   * page never waits for the slowest file before showing anything.
   */
  async getTokensForAddress(address: string, onProgress?: ProgressListener): Promise<KaijuNFT[]> {
    const cacheKey = `wallet:${String(address ?? '').trim().toLowerCase()}`
    const cached = this.cache.get<KaijuNFT[]>(cacheKey)
    if (cached) return cached

    let load = this.walletLoads.get(cacheKey)
    if (!load) {
      load = { listeners: new Set(), latest: null }
      this.walletLoads.set(cacheKey, load)
    }
    if (onProgress) {
      load.listeners.add(onProgress)
      if (load.latest) onProgress(load.latest)
    }
    const current = load

    try {
      return await this.once(cacheKey, async () => {
        const tokens = await readTokensOfOwner(this.callMany, String(address ?? ''))
        const kaijus: KaijuNFT[] = tokens.map(token => this.bare(token))
        const waiting = new Set(tokens.map(token => token.tokenId))

        let timer: ReturnType<typeof setTimeout> | null = null
        const report = () => {
          timer = null
          current.latest = { kaijus: [...kaijus], loadingDetails: [...waiting] }
          for (const listener of current.listeners) {
            try {
              listener(current.latest)
            } catch {
              // A page that fails to draw must not stop the collection loading.
            }
          }
        }
        report()

        await mapPool(tokens, METADATA_CONCURRENCY, async (token, index) => {
          kaijus[index] = (await this.describe(token, false)).nft
          waiting.delete(token.tokenId)
          if (timer === null) timer = setTimeout(report, PROGRESS_EVERY_MS)
        })
        if (timer !== null) clearTimeout(timer)
        report()

        this.cache.set(cacheKey, kaijus, KEEP_MS.wallet)
        return kaijus
      })
    } catch (error) {
      throw ErrorHandler.normalize(error, { action: 'getTokensForAddress' })
    } finally {
      this.walletLoads.delete(cacheKey)
    }
  }

  clearCache(): void {
    this.cache.clear()
    this.pending.clear()
    this.walletLoads.clear()
  }
}

// Export singleton
const blockchainCryptoKaijuService = new BlockchainCryptoKaijuService()
export default blockchainCryptoKaijuService
