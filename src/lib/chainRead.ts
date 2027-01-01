// src/lib/chainRead.ts
// Read-only access to Ethereum for the browser. Nothing here can sign or send.
//
// Every read is tried in two places:
//   1. this site's own endpoints (/api/chain/...), which use the project's
//      connection and fall back to public nodes;
//   2. if that gives no answer and a wallet project ID is set, the wallet
//      provider's connection.
// So a page that reads the chain keeps working when either one is down, and
// when the site is built without a wallet project ID. If neither answers the
// read fails with ChainUnavailableError: callers show "could not check", never
// "not found" and never a made-up number.

import {
  MULTICALL3_ADDRESS,
  READ_TARGETS,
  SELECTOR_MINT_PRICE,
  SELECTOR_TOTAL_SUPPLY,
  decodeAggregate3,
  encodeAggregate3,
  statsFromAnswers,
  type ReadTarget,
} from '@/lib/kaijuAbi'
import { ChainUnavailableError, withTimeout } from '@/lib/kaijuLookup'
import { shapeReceipt, type ReceiptLike } from '@/lib/mintLookup'
import { REOWN_PROJECT_ID } from '@/lib/walletConfig'

const SITE_TIMEOUT_MS = 6_000
const PROVIDER_TIMEOUT_MS = 8_000

export const READ_URL = '/api/chain/read/'
export const STATS_URL = '/api/chain/stats/'
/** The wallet provider's Ethereum mainnet endpoint. */
export const providerUrl = (projectId: string) =>
  `https://rpc.walletconnect.org/v1/?chainId=eip155:1&projectId=${encodeURIComponent(projectId)}`

/** Fetches JSON, giving up (and cancelling the request) after `ms`. Throws on any non-2xx answer. */
async function requestJson(url: string, init: RequestInit, ms: number): Promise<unknown> {
  const controller = new AbortController()
  const run = async () => {
    const response = await fetch(url, { ...init, signal: controller.signal })
    if (!response.ok) throw new Error(`Status ${response.status}`)
    return response.json()
  }
  try {
    return await withTimeout(run(), ms, 'The blockchain request')
  } catch (error) {
    controller.abort()
    throw error
  }
}

const postJson = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

const askSite = (request: unknown) => requestJson(READ_URL, postJson(request), SITE_TIMEOUT_MS)

/** One JSON-RPC call through the wallet provider. Throws when it is not set up or gives no result. */
async function askProvider(method: string, params: unknown[]): Promise<unknown> {
  if (!REOWN_PROJECT_ID) throw new ChainUnavailableError()
  const body = (await requestJson(
    providerUrl(REOWN_PROJECT_ID),
    postJson({ jsonrpc: '2.0', id: 1, method, params }),
    PROVIDER_TIMEOUT_MS
  )) as { result?: unknown } | null
  if (!body || body.result === undefined) throw new ChainUnavailableError('No result from the provider')
  return body.result
}

/** Tries the site, then the provider. Whatever went wrong, the caller sees one kind of error. */
async function firstAnswer<T>(fromSite: () => Promise<T>, fromProvider: () => Promise<T>): Promise<T> {
  try {
    return await fromSite()
  } catch {
    try {
      return await fromProvider()
    } catch (error) {
      throw error instanceof ChainUnavailableError ? error : new ChainUnavailableError()
    }
  }
}

const isAnswerList = (value: unknown, length: number): value is Array<string | null> =>
  Array.isArray(value) && value.length === length && value.every(item => item === null || typeof item === 'string')

/** Read calls through the wallet provider, in one request. */
async function providerCalls(target: ReadTarget, calls: string[]): Promise<Array<string | null>> {
  const data = encodeAggregate3(READ_TARGETS[target], calls)
  const answer = await askProvider('eth_call', [{ to: MULTICALL3_ADDRESS, data }, 'latest'])
  const answers = typeof answer === 'string' ? decodeAggregate3(answer, calls.length) : null
  if (!answers) throw new Error('Unexpected answer')
  return answers
}

/**
 * Runs read calls against one of the site's contracts. Each answer is the raw
 * hex result, or null where the contract rejected that call.
 */
export async function readCalls(target: ReadTarget, calls: string[]): Promise<Array<string | null>> {
  if (calls.length === 0) return []
  return firstAnswer(
    async () => {
      const body = (await askSite({ type: 'calls', target, calls })) as { results?: unknown } | null
      if (!isAnswerList(body?.results, calls.length)) throw new Error('Unexpected answer')
      return body.results
    },
    () => providerCalls(target, calls)
  )
}

/** The receipt of a transaction, or null while no node has seen it mined. */
export async function readReceipt(hash: string): Promise<ReceiptLike | null> {
  return firstAnswer<ReceiptLike | null>(
    async () => {
      const body = (await askSite({ type: 'receipt', hash })) as { receipt?: unknown } | null
      if (!body || !('receipt' in body)) throw new Error('Unexpected answer')
      if (body.receipt === null) return null
      if (!isShapedReceipt(body.receipt)) throw new Error('Unexpected answer')
      return body.receipt
    },
    async () => {
      const raw = await askProvider('eth_getTransactionReceipt', [hash])
      if (raw === null) return null
      const receipt = shapeReceipt(raw)
      if (!receipt) throw new Error('Unexpected answer')
      return receipt
    }
  )
}

/** A receipt as this site's endpoint sends it. Anything else is not trusted as an answer. */
function isShapedReceipt(value: unknown): value is ReceiptLike {
  if (!value || typeof value !== 'object') return false
  const { status, logs } = value as { status?: unknown; logs?: unknown }
  if (status !== 'success' && status !== 'reverted') return false
  return (
    Array.isArray(logs) &&
    logs.every(
      log =>
        log &&
        typeof log === 'object' &&
        typeof log.address === 'string' &&
        Array.isArray(log.topics) &&
        log.topics.every((topic: unknown) => typeof topic === 'string')
    )
  )
}

export interface WalletFunds {
  balanceWei: bigint
  gasPriceWei: bigint
}

const isWeiString = (value: unknown): value is string => typeof value === 'string' && /^(0|[1-9]\d{0,77})$/.test(value)
const quantity = (value: unknown): bigint => {
  if (typeof value !== 'string' || !/^0x[0-9a-f]{1,64}$/i.test(value)) throw new Error('Unexpected answer')
  return BigInt(value)
}

/**
 * The ETH a wallet holds and the current gas price, to work out whether it can
 * cover a mint or a shipping payment. Throws ChainUnavailableError when neither
 * source answers: the caller then says nothing about the balance.
 */
export async function readFunds(address: string): Promise<WalletFunds> {
  return firstAnswer(
    async () => {
      const body = (await askSite({ type: 'funds', address })) as Record<string, unknown> | null
      if (!body || !isWeiString(body.balanceWei) || !isWeiString(body.gasPriceWei) || body.gasPriceWei === '0') {
        throw new Error('Unexpected answer')
      }
      return { balanceWei: BigInt(body.balanceWei), gasPriceWei: BigInt(body.gasPriceWei) }
    },
    async () => {
      const [balance, gasPrice] = await Promise.all([
        askProvider('eth_getBalance', [address, 'latest']),
        askProvider('eth_gasPrice', []),
      ])
      const funds = { balanceWei: quantity(balance), gasPriceWei: quantity(gasPrice) }
      if (funds.gasPriceWei <= BigInt(0)) throw new Error('Unexpected answer')
      return funds
    }
  )
}

export interface ChainStats {
  mintPriceWei: bigint | null
  totalSupply: number | null
}

/** The mint price and the number minted. A field is null where the contract gave no answer. */
export async function readStats(): Promise<ChainStats> {
  return firstAnswer(
    async () => {
      const body = (await requestJson(STATS_URL, {}, SITE_TIMEOUT_MS)) as Record<string, unknown> | null
      if (!body || !('mintPriceWei' in body) || !('totalSupply' in body)) throw new Error('Unexpected answer')
      const { mintPriceWei, totalSupply } = body
      if (mintPriceWei !== null && !(typeof mintPriceWei === 'string' && /^[1-9]\d{0,30}$/.test(mintPriceWei))) {
        throw new Error('Unexpected answer')
      }
      if (totalSupply !== null && !(typeof totalSupply === 'number' && Number.isSafeInteger(totalSupply) && totalSupply >= 0)) {
        throw new Error('Unexpected answer')
      }
      return { mintPriceWei: mintPriceWei === null ? null : BigInt(mintPriceWei), totalSupply }
    },
    async () => {
      const [[supplyHex], [priceHex]] = await Promise.all([
        providerCalls('kaiju', [SELECTOR_TOTAL_SUPPLY]),
        providerCalls('minter', [SELECTOR_MINT_PRICE]),
      ])
      return statsFromAnswers(supplyHex, priceHex)
    }
  )
}
