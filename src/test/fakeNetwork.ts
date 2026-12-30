// src/test/fakeNetwork.ts
// A stand-in for fetch used by tests: answers Ethereum JSON-RPC, the ETH price
// feed and Airtable from in-memory state, and fails on anything else.

import { SHIPPING_PAYMENT_ADDRESS } from '@/lib/shipping'

export const KAIJU_NFT = '0x102c527714ab7e652630cac7a30abb482b041fd0'

export interface FakeTx {
  from: string
  to: string | null
  valueWei: bigint
  /** 'confirmed' | 'reverted' | 'pending' */
  state: 'confirmed' | 'reverted' | 'pending'
}

export interface FakeNetworkState {
  transactions: Record<string, FakeTx>
  /** ETH price in USD, or null to make the price feed fail. */
  ethPriceUSD: number | null
  /** nfcId (bytes32 hex) -> { tokenId, owner } */
  tokens: Record<string, { tokenId: number; owner: string }>
  /** Records already in Airtable. */
  airtableRecords: Array<Record<string, unknown>>
  /** Column names the table has; a write or formula using another one gets 422. */
  airtableColumns: Set<string>
  /** Force a status for every Airtable call (e.g. 403). */
  airtableStatus: number | null
  rpcDown: boolean
  calls: { url: string; method: string; body?: unknown }[]
}

export const LEGACY_COLUMNS = [
  'Order Number', 'Status', 'Customer Name', 'Email', 'Phone', 'Shipping Address', 'Special Instructions',
  'NFTs', 'NFT Count', 'Shipping Cost', 'Currency', 'Created At', 'NFC IDs', 'Token URIs',
]
export const PAYMENT_COLUMNS = ['Transaction Hash', 'Wallet Address', 'Amount Paid ETH', 'ETH Price USD', 'Review Notes']

export function createState(overrides: Partial<FakeNetworkState> = {}): FakeNetworkState {
  return {
    transactions: {},
    ethPriceUSD: 3000,
    tokens: {},
    airtableRecords: [],
    airtableColumns: new Set([...LEGACY_COLUMNS, ...PAYMENT_COLUMNS]),
    airtableStatus: null,
    rpcDown: false,
    calls: [],
    ...overrides,
  }
}

export function shippingPayment(from: string, eth: number, state: FakeTx['state'] = 'confirmed'): FakeTx {
  return { from, to: SHIPPING_PAYMENT_ADDRESS, valueWei: BigInt(Math.round(eth * 1e6)) * BigInt('1000000000000'), state }
}

const word = (hex: string) => hex.replace(/^0x/, '').padStart(64, '0')
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function handleRpc(state: FakeNetworkState, payload: { method: string; params: any[] }) {
  const { method, params } = payload
  if (method === 'eth_getTransactionByHash') {
    const tx = state.transactions[String(params[0]).toLowerCase()]
    if (!tx) return { result: null }
    return {
      result: {
        hash: params[0],
        from: tx.from,
        to: tx.to,
        value: '0x' + tx.valueWei.toString(16),
        blockNumber: tx.state === 'pending' ? null : '0x10',
      },
    }
  }
  if (method === 'eth_getTransactionReceipt') {
    const tx = state.transactions[String(params[0]).toLowerCase()]
    if (!tx || tx.state === 'pending') return { result: null }
    return { result: { status: tx.state === 'confirmed' ? '0x1' : '0x0', blockNumber: '0x10', transactionHash: params[0] } }
  }
  if (method === 'eth_call') {
    const data: string = params[0].data
    const selector = data.slice(0, 10)
    const arg = '0x' + data.slice(10)
    if (selector === '0x5cacd319') {
      const token = state.tokens[arg.toLowerCase()]
      if (!token) return { error: { code: 3, message: 'execution reverted' } }
      return { result: '0x' + word(token.tokenId.toString(16)) + word(arg) + word('80') + word('0') + word('0') }
    }
    if (selector === '0x6352211e') {
      const tokenId = Number(BigInt(arg))
      const token = Object.values(state.tokens).find(t => t.tokenId === tokenId)
      if (!token) return { error: { code: 3, message: 'execution reverted' } }
      return { result: '0x' + word(token.owner) }
    }
  }
  return { error: { code: -32601, message: 'method not found' } }
}

function handleAirtable(state: FakeNetworkState, url: URL, init?: RequestInit): Response {
  if (state.airtableStatus) return json({ error: { type: 'FORCED' } }, state.airtableStatus)

  if ((init?.method ?? 'GET') === 'POST') {
    const { fields } = JSON.parse(String(init?.body)) as { fields: Record<string, unknown> }
    const unknown = Object.keys(fields).filter(name => !state.airtableColumns.has(name))
    if (unknown.length) return json({ error: { type: 'UNKNOWN_FIELD_NAME', message: unknown.join(',') } }, 422)
    state.airtableRecords.push(fields)
    return json({ id: `rec${state.airtableRecords.length}`, fields })
  }

  const formula = url.searchParams.get('filterByFormula') ?? ''
  const columns = [...formula.matchAll(/\{([^}]+)\}/g)].map(m => m[1])
  if (columns.some(name => !state.airtableColumns.has(name))) {
    return json({ error: { type: 'INVALID_FILTER_BY_FORMULA' } }, 422)
  }
  // Good enough for tests: a record matches when any quoted value in the
  // formula appears in any of its text fields.
  const needles = [...formula.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]).filter(Boolean)
  const records = state.airtableRecords.filter(fields =>
    needles.some(needle => Object.values(fields).some(v => typeof v === 'string' && v.toLowerCase().includes(needle)))
  )
  return json({ records: records.map((fields, i) => ({ id: `rec${i}`, fields })) })
}

export function createFetch(state: FakeNetworkState): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    state.calls.push({ url: url.href, method: init?.method ?? 'GET', body })

    if (url.hostname === 'api.airtable.com') return handleAirtable(state, url, init)
    if (url.hostname === 'api.coingecko.com') {
      return state.ethPriceUSD === null ? json({}, 429) : json({ ethereum: { usd: state.ethPriceUSD } })
    }
    if (body && body.jsonrpc === '2.0') {
      if (state.rpcDown) return json({}, 503)
      return json({ jsonrpc: '2.0', id: body.id, ...handleRpc(state, body) })
    }
    throw new Error(`Unexpected request in test: ${url.href}`)
  }) as typeof fetch
}
