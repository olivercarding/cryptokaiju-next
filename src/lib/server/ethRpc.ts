// src/lib/server/ethRpc.ts
// Minimal JSON-RPC client for server-side reads from Ethereum mainnet, with
// fallback endpoints. Server only: do not import from client components.

const REQUEST_TIMEOUT_MS = 8000

function getEndpoints(): string[] {
  const endpoints: string[] = []
  if (process.env.ETH_RPC_URL) endpoints.push(process.env.ETH_RPC_URL)
  endpoints.push('https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org')
  return endpoints
}

export class RpcUnavailableError extends Error {
  constructor(message = 'No Ethereum RPC endpoint responded') {
    super(message)
    this.name = 'RpcUnavailableError'
  }
}

export type RpcFetch = typeof fetch

export interface RpcError {
  code?: number
  message?: string
}

/** True when the node ran the call and the contract rejected it. */
export function isRevert(error: RpcError | undefined): boolean {
  if (!error) return false
  return error.code === 3 || /revert/i.test(error.message || '')
}

/**
 * How a request is marked for the Next.js fetch cache. Answers are never
 * cached at this level, so a rate-limit reply is never remembered.
 * - 'no-store' (default): for request handlers.
 * - 'managed': for calls made inside `unstable_cache`, which already keeps
 *   nested requests out of the cache and stores only the finished result.
 *   (An explicit no-store there would abort static rendering of the page.)
 */
export type RpcCacheMode = 'no-store' | 'managed'

export function fetchCacheInit(mode: RpcCacheMode = 'no-store'): RequestInit {
  return mode === 'no-store' ? { cache: 'no-store' } : {}
}

/** Next.js signals "render this on demand" by throwing; never swallow it. */
export function isFrameworkSignal(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { digest?: unknown }).digest === 'DYNAMIC_SERVER_USAGE'
}

function requestInit(body: unknown, signal: AbortSignal, mode?: RpcCacheMode): RequestInit {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
    ...fetchCacheInit(mode),
  }
}

/**
 * Calls one JSON-RPC method, trying each endpoint in turn. A reverted call is
 * a real answer and is returned as `{ error }`. Any other error from an
 * endpoint (rate limit, internal error) or a transport failure moves on to the
 * next endpoint.
 */
export async function rpcCall<T = unknown>(
  method: string,
  params: unknown[],
  fetchImpl: RpcFetch = fetch,
  cacheMode?: RpcCacheMode
): Promise<{ result?: T; error?: RpcError }> {
  for (const endpoint of getEndpoints()) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      const response = await fetchImpl(
        endpoint,
        requestInit({ jsonrpc: '2.0', id: 1, method, params }, controller.signal, cacheMode)
      )
      if (!response.ok) continue
      const body = (await response.json()) as { result?: T; error?: RpcError }
      if (!body) continue
      if (body.result !== undefined) return body
      if (isRevert(body.error)) return body
    } catch (error) {
      if (isFrameworkSignal(error)) throw error
      // otherwise try the next endpoint
    } finally {
      clearTimeout(timer)
    }
  }
  throw new RpcUnavailableError()
}

// Multicall3, deployed at the same address on every major chain. It runs many
// read calls inside one eth_call, which free public nodes accept where they
// refuse large JSON-RPC batches.
export const MULTICALL3_ADDRESS = '0xca11bde05977b3631167028862be2a173976ca11'
const SELECTOR_AGGREGATE3 = '0x82ad56cb' // aggregate3((address,bool,bytes)[])
const MULTICALL_CHUNK = 400

const hexWord = (value: number) => value.toString(16).padStart(64, '0')

/** ABI-encodes aggregate3 for `calls` to one contract, each allowed to fail. */
export function encodeAggregate3(target: string, calls: string[]): string {
  const address = target.replace(/^0x/, '').toLowerCase().padStart(64, '0')
  const tuples = calls.map(call => {
    const data = call.replace(/^0x/, '')
    const padded = data.padEnd(Math.ceil(data.length / 64) * 64, '0')
    // target, allowFailure = true, offset of the bytes, their length, the bytes
    return address + hexWord(1) + hexWord(0x60) + hexWord(data.length / 2) + padded
  })
  let offset = calls.length * 32
  const offsets = tuples.map(tuple => {
    const encoded = hexWord(offset)
    offset += tuple.length / 2
    return encoded
  })
  return SELECTOR_AGGREGATE3 + hexWord(0x20) + hexWord(calls.length) + offsets.join('') + tuples.join('')
}

/**
 * Decodes the (bool success, bytes returnData)[] answer of aggregate3. Each
 * entry is the raw hex result, or null where that call failed. Returns null
 * if the answer is not well formed for `expected` calls.
 */
export function decodeAggregate3(hex: string, expected: number): Array<string | null> | null {
  const data = hex.replace(/^0x/, '')
  if (!/^[0-9a-fA-F]*$/.test(data)) return null
  const limit = data.length / 2
  const numberAt = (byteOffset: number): number => {
    if (!Number.isSafeInteger(byteOffset) || byteOffset < 0 || byteOffset + 32 > limit) return NaN
    const value = BigInt('0x' + data.slice(byteOffset * 2, byteOffset * 2 + 64))
    return value > BigInt(limit) ? NaN : Number(value)
  }

  const arrayStart = numberAt(0)
  if (numberAt(arrayStart) !== expected) return null
  const base = arrayStart + 32
  const answers: Array<string | null> = []
  for (let index = 0; index < expected; index++) {
    const tupleStart = base + numberAt(base + index * 32)
    const success = numberAt(tupleStart)
    const bytesStart = tupleStart + numberAt(tupleStart + 32)
    const length = numberAt(bytesStart)
    if (Number.isNaN(success) || Number.isNaN(length) || bytesStart + 32 + length > limit) return null
    answers.push(success ? '0x' + data.slice((bytesStart + 32) * 2, (bytesStart + 32 + length) * 2) : null)
  }
  return answers
}

/**
 * Runs many read calls against one contract in as few requests as possible.
 * Each answer is the raw hex result, or null where that call reverted. Throws
 * RpcUnavailableError if the chain could not be read.
 */
export async function ethCallMany(
  to: string,
  calls: string[],
  fetchImpl: RpcFetch = fetch,
  cacheMode?: RpcCacheMode
): Promise<Array<string | null>> {
  const answers: Array<string | null> = []
  for (let start = 0; start < calls.length; start += MULTICALL_CHUNK) {
    const chunk = calls.slice(start, start + MULTICALL_CHUNK)
    const { result } = await rpcCall<string>(
      'eth_call',
      [{ to: MULTICALL3_ADDRESS, data: encodeAggregate3(to, chunk) }, 'latest'],
      fetchImpl,
      cacheMode
    )
    const decoded = typeof result === 'string' ? decodeAggregate3(result, chunk.length) : null
    if (!decoded) throw new RpcUnavailableError('Unexpected answer from the chain')
    answers.push(...decoded)
  }
  return answers
}

export interface RpcTransaction {
  hash: string
  from: string
  to: string | null
  value: string
  blockNumber: string | null
}

export interface RpcReceipt {
  status: string
  blockNumber: string
  transactionHash: string
}

export async function getTransaction(hash: string, fetchImpl?: RpcFetch): Promise<RpcTransaction | null> {
  const { result } = await rpcCall<RpcTransaction | null>('eth_getTransactionByHash', [hash], fetchImpl)
  return result ?? null
}

export async function getTransactionReceipt(hash: string, fetchImpl?: RpcFetch): Promise<RpcReceipt | null> {
  const { result } = await rpcCall<RpcReceipt | null>('eth_getTransactionReceipt', [hash], fetchImpl)
  return result ?? null
}

/** eth_call returning the raw hex result, or null when the call reverts. */
export async function ethCall(to: string, data: string, fetchImpl?: RpcFetch): Promise<string | null> {
  const { result } = await rpcCall<string>('eth_call', [{ to, data }, 'latest'], fetchImpl)
  return typeof result === 'string' ? result : null
}
