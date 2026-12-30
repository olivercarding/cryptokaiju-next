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

/**
 * Calls one JSON-RPC method, trying each endpoint in turn. A JSON-RPC level
 * error (for example a reverted eth_call) is returned as `{ error }` from the
 * first endpoint that answers; only transport failures move to the next one.
 */
export async function rpcCall<T = unknown>(
  method: string,
  params: unknown[],
  fetchImpl: RpcFetch = fetch
): Promise<{ result?: T; error?: { code?: number; message?: string } }> {
  for (const endpoint of getEndpoints()) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: controller.signal,
        cache: 'no-store',
      })
      if (!response.ok) continue
      const body = (await response.json()) as { result?: T; error?: { code?: number; message?: string } }
      if (body && (body.result !== undefined || body.error)) return body
    } catch {
      // try the next endpoint
    } finally {
      clearTimeout(timer)
    }
  }
  throw new RpcUnavailableError()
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
  const { result, error } = await rpcCall<string>('eth_call', [{ to, data }, 'latest'], fetchImpl)
  if (error || typeof result !== 'string') return null
  return result
}
