// src/lib/kaijuLookup.ts
// Looking Kaiju up on the contract: by token ID, by NFC ID, and by owner.
// No network code here: the caller supplies `callMany`, which runs read calls
// in one request (through Multicall3) and says for each whether the contract
// accepted it. So every function can answer three different things and never
// mixes them up:
//   - a token                       it exists
//   - null                          the contract says it does not exist
//   - ChainUnavailableError thrown  the chain could not be read

import {
  classifyQuery,
  decodeAddress,
  decodeTokenDetails,
  decodeUintArray,
  displayNfcId,
  isAddress,
  isValidTokenId,
  nfcCandidates,
  nfcDetailsCall,
  ownerOfCall,
  tokenDetailsCall,
  tokensOfCall,
} from '@/lib/kaijuAbi'

/**
 * Runs read calls against the Kaiju contract. Each answer is the raw hex
 * result, or null where the contract rejected that call. Rejects when the
 * chain could not be read at all.
 */
export type CallMany = (calls: string[]) => Promise<Array<string | null>>

/** The chain could not be read (offline, timed out, rate limited, garbled answer). Worth retrying. */
export class ChainUnavailableError extends Error {
  constructor(message = 'The blockchain could not be read') {
    super(message)
    this.name = 'ChainUnavailableError'
  }
}

/** The input cannot be a token ID, NFC ID or wallet address. Retrying will not help. */
export class InvalidLookupError extends Error {
  constructor(
    public readonly field: 'tokenId' | 'nfcId' | 'address' | 'query',
    public readonly value: string
  ) {
    super(`Not a valid ${field}`)
    this.name = 'InvalidLookupError'
  }
}

export interface ChainToken {
  tokenId: string
  /** As shown on the site; empty when the token has none. */
  nfcId: string
  owner: string
  tokenURI: string
  /** Seconds since 1970, as stored by the contract; 0 when not set. */
  birthDate: number
}

/** Calls per request. Keeps each request well inside what public nodes accept. */
export const CALLS_PER_REQUEST = 200

/** Rejects with ChainUnavailableError if `promise` has not settled in time. */
export function withTimeout<T>(promise: Promise<T>, ms: number, what = 'The request'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ChainUnavailableError(`${what} timed out after ${ms} ms`)), ms)
    promise.then(
      value => {
        clearTimeout(timer)
        resolve(value)
      },
      error => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

/** Anything that goes wrong while reading the chain is reported as "unavailable", never as an answer. */
async function read(callMany: CallMany, calls: string[]): Promise<Array<string | null>> {
  const answers: Array<string | null> = []
  for (let start = 0; start < calls.length; start += CALLS_PER_REQUEST) {
    const chunk = calls.slice(start, start + CALLS_PER_REQUEST)
    let result: Array<string | null>
    try {
      result = await callMany(chunk)
    } catch (error) {
      if (error instanceof ChainUnavailableError) throw error
      throw new ChainUnavailableError(error instanceof Error ? error.message : undefined)
    }
    if (!Array.isArray(result) || result.length !== chunk.length) {
      throw new ChainUnavailableError('Unexpected answer from the chain')
    }
    answers.push(...result)
  }
  return answers
}

function toToken(detailsHex: string, owner: string): ChainToken {
  const details = decodeTokenDetails(detailsHex)
  if (!details) throw new ChainUnavailableError('Token details could not be read')
  return {
    tokenId: details.tokenId.toString(),
    nfcId: displayNfcId(details.nfcId),
    owner,
    tokenURI: details.tokenURI,
    birthDate: Number(details.birthDate),
  }
}

/** The token with this ID, or null if it was never minted or has been burned. */
export async function readToken(callMany: CallMany, tokenId: string): Promise<ChainToken | null> {
  const id = tokenId.trim()
  if (!isValidTokenId(id)) throw new InvalidLookupError('tokenId', tokenId)

  const [ownerHex, detailsHex] = await read(callMany, [ownerOfCall(id), tokenDetailsCall(id)])
  const owner = ownerHex ? decodeAddress(ownerHex) : null
  if (!owner || !detailsHex) return null
  return toToken(detailsHex, owner)
}

/**
 * The token carrying this NFC ID, or null if no token has it.
 *
 * For an unknown ID the contract answers with token 0's details (or rejects
 * the call when token 0 does not exist), so the token ID in the answer says
 * nothing. A match is an answer whose stored NFC ID is the one asked for.
 */
export async function readTokenByNfc(callMany: CallMany, nfcId: string): Promise<ChainToken | null> {
  const candidates = nfcCandidates(nfcId)
  if (candidates.length === 0) throw new InvalidLookupError('nfcId', nfcId)

  const answers = await read(callMany, candidates.map(nfcDetailsCall))
  for (let index = 0; index < candidates.length; index++) {
    const answer = answers[index]
    if (!answer) continue
    const details = decodeTokenDetails(answer)
    if (!details) throw new ChainUnavailableError('NFC details could not be read')
    if (details.nfcId !== candidates[index]) continue

    const [ownerHex] = await read(callMany, [ownerOfCall(details.tokenId.toString())])
    const owner = ownerHex ? decodeAddress(ownerHex) : null
    return owner ? toToken(answer, owner) : null
  }
  return null
}

/**
 * Every Kaiju the address owns, straight from the contract, lowest token ID
 * first. The list is complete however many other NFTs the wallet holds.
 */
export async function readTokensOfOwner(callMany: CallMany, address: string): Promise<ChainToken[]> {
  const owner = address.trim().toLowerCase()
  if (!isAddress(owner)) throw new InvalidLookupError('address', address)

  const [idsHex] = await read(callMany, [tokensOfCall(owner)])
  const ids = idsHex ? decodeUintArray(idsHex) : null
  if (!ids) throw new ChainUnavailableError('The list of tokens could not be read')
  if (ids.length === 0) return []

  const unique = [...new Set(ids)].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1))
  const answers = await read(callMany, unique.map(tokenDetailsCall))
  const tokens: ChainToken[] = []
  for (const answer of answers) {
    // Rejected: the token left the wallet by being burned between the two reads.
    if (answer) tokens.push(toToken(answer, owner))
  }
  return tokens
}

export type SearchOutcome = { token: ChainToken | null; kind: 'token' | 'nfc' }

/** Looks up whatever was typed into a search box. */
export async function searchChain(callMany: CallMany, input: string): Promise<SearchOutcome> {
  const query = classifyQuery(input)
  if (query.kind === 'token') return { kind: 'token', token: await readToken(callMany, query.tokenId) }
  if (query.kind === 'nfc') return { kind: 'nfc', token: await readTokenByNfc(callMany, query.nfcId) }
  throw new InvalidLookupError('query', input)
}

/** Runs `task` over `items`, at most `limit` at a time, keeping the order of the results. */
export async function mapPool<T, R>(items: readonly T[], limit: number, task: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker))
  return results
}

export interface RetryOptions {
  /** Extra attempts after the first one. */
  retries: number
  delayMs: number
  shouldRetry: (error: unknown) => boolean
  /** Checked before every attempt and after every wait; a cancelled run stops quietly. */
  isCancelled?: () => boolean
  sleep?: (ms: number) => Promise<void>
}

export class CancelledError extends Error {
  constructor() {
    super('Cancelled')
    this.name = 'CancelledError'
  }
}

/**
 * Runs `task`, trying again a fixed number of times when the failure is worth
 * retrying. There is one chain of attempts and it always ends: with the
 * result, with the last error, or with CancelledError.
 */
export async function runWithRetry<T>(task: () => Promise<T>, options: RetryOptions): Promise<T> {
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)))
  for (let attempt = 0; ; attempt++) {
    if (options.isCancelled?.()) throw new CancelledError()
    try {
      return await task()
    } catch (error) {
      if (options.isCancelled?.()) throw new CancelledError()
      if (attempt >= options.retries || !options.shouldRetry(error)) throw error
      await sleep(options.delayMs)
    }
  }
}
