// src/lib/server/chainApi.ts
// What a browser may ask this site to read from Ethereum, and how the answers
// are shaped. Nothing is forwarded as given: the only things that can be run
// are read calls against the two CryptoKaiju contracts and the lookup of one
// transaction receipt. Server only.

import {
  READ_TARGETS,
  SELECTOR_MINT_PRICE,
  SELECTOR_TOTAL_SUPPLY,
  isAddress,
  isReadTarget,
  statsFromAnswers,
  type ReadTarget,
} from '@/lib/kaijuAbi'
import { shapeReceipt, type ReceiptLike } from '@/lib/mintLookup'
import { RpcUnavailableError, ethCallMany, rpcCall, type RpcFetch } from './ethRpc'

/** The most read calls in one request; the browser sends at most this many. */
export const MAX_CALLS = 200
/** Room for MAX_CALLS of the longest call the site makes, with JSON around them. */
export const MAX_BODY_BYTES = 64 * 1024

// A function selector followed by at most four 32-byte arguments.
const CALL_PATTERN = /^0x[0-9a-f]{8}(?:[0-9a-f]{64}){0,4}$/i
const HASH_PATTERN = /^0x[0-9a-f]{64}$/i

export type ChainReadRequest =
  | { type: 'calls'; target: ReadTarget; calls: string[] }
  | { type: 'receipt'; hash: string }

export type ChainReadAnswer = { results: Array<string | null> } | { receipt: ReceiptLike | null }

/** The request, or null when it is not one this site answers. */
export function parseChainReadRequest(body: unknown): ChainReadRequest | null {
  if (!body || typeof body !== 'object') return null
  const { type, target, calls, hash } = body as Record<string, unknown>

  if (type === 'calls') {
    if (!isReadTarget(target) || !Array.isArray(calls)) return null
    if (calls.length < 1 || calls.length > MAX_CALLS) return null
    if (!calls.every(call => typeof call === 'string' && CALL_PATTERN.test(call))) return null
    return { type, target, calls: calls as string[] }
  }
  if (type === 'receipt') {
    if (typeof hash !== 'string' || !HASH_PATTERN.test(hash)) return null
    return { type, hash: hash.toLowerCase() }
  }
  return null
}

function addressOf(target: ReadTarget): string {
  const address = READ_TARGETS[target]
  // The minter's address can be set in the site's settings; never call a malformed one.
  if (!isAddress(address)) throw new RpcUnavailableError('Contract address is not configured')
  return address
}

/** Runs a parsed request. Throws RpcUnavailableError when the chain could not be read. */
export async function runChainRead(request: ChainReadRequest, fetchImpl?: RpcFetch): Promise<ChainReadAnswer> {
  if (request.type === 'calls') {
    return { results: await ethCallMany(addressOf(request.target), request.calls, fetchImpl) }
  }

  const { result } = await rpcCall<unknown>('eth_getTransactionReceipt', [request.hash], fetchImpl)
  // A node answers null for a transaction it has not seen mined.
  if (result === null || result === undefined) return { receipt: null }
  const receipt = shapeReceipt(result)
  if (!receipt) throw new RpcUnavailableError('Unexpected receipt from the chain')
  return { receipt }
}

/** The two numbers every visitor to the home page sees. Null where the contract gave no answer. */
export interface ChainStats {
  /** Price of one mystery box in wei, as a decimal string. */
  mintPriceWei: string | null
  totalSupply: number | null
}

export async function readChainStats(fetchImpl?: RpcFetch): Promise<ChainStats> {
  const [[supplyHex], [priceHex]] = await Promise.all([
    ethCallMany(addressOf('kaiju'), [SELECTOR_TOTAL_SUPPLY], fetchImpl),
    ethCallMany(addressOf('minter'), [SELECTOR_MINT_PRICE], fetchImpl),
  ])
  const stats = statsFromAnswers(supplyHex, priceHex)
  return { mintPriceWei: stats.mintPriceWei === null ? null : stats.mintPriceWei.toString(), totalSupply: stats.totalSupply }
}
