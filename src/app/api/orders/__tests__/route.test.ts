import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as route from '@/app/api/orders/route'
import { resetRateLimits } from '@/lib/server/rateLimit'
import { createFetch, createState, LEGACY_COLUMNS, shippingPayment, type FakeNetworkState } from '@/test/fakeNetwork'

const TX = '0x' + '11'.repeat(32)
const WALLET = '0x' + 'aa'.repeat(20)
const OTHER = '0x' + 'bb'.repeat(20)
const NFC = '0x' + '04a1b2c3'.padEnd(64, '0')

function body(overrides: Record<string, unknown> = {}) {
  return {
    transactionHash: TX,
    walletAddress: WALLET,
    mintedNFTs: [{ nfcId: NFC, name: 'Genesis', tokenUri: 'QmExample' }],
    shippingInfo: {
      firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', address1: '1 Analytical Way',
      city: 'London', postalCode: 'N1 1AA', country: 'GB',
    },
    ...overrides,
  }
}

async function post(payload: unknown, ip = '203.0.113.1') {
  const request = new NextRequest('http://localhost/api/orders/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  })
  const response = await route.POST(request)
  return { status: response.status, json: (await response.json()) as Record<string, any> }
}

/** A world where WALLET has paid 0.004 ETH ($12 at $3000) for one item to GB and owns the token. */
function paidState(overrides: Partial<FakeNetworkState> = {}) {
  return createState({
    transactions: { [TX]: shippingPayment(WALLET, 0.004) },
    tokens: { [NFC]: { tokenId: 7, owner: WALLET } },
    ...overrides,
  })
}

/** Requests made to the order store, as "GET" or "POST". */
function storeCalls(state: FakeNetworkState) {
  return state.calls.filter(call => call.url.includes('api.airtable.com')).map(call => call.method)
}

function useNetwork(state: FakeNetworkState, configured = true) {
  vi.stubGlobal('fetch', createFetch(state))
  vi.stubEnv('AIRTABLE_BASE_ID', configured ? 'appTest' : '')
  vi.stubEnv('AIRTABLE_API_KEY', configured ? 'test-key' : '')
}

describe('POST /api/orders', () => {
  beforeEach(() => {
    resetRateLimits()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('has no GET handler', () => {
    expect('GET' in route).toBe(false)
  })

  it('saves a verified order as Payment Confirmed with a server-generated number', async () => {
    const state = paidState()
    useNetwork(state)
    const { status, json } = await post(body({ orderNumber: 'CK-CLIENT', status: 'Shipped' }))
    expect(status).toBe(200)
    expect(json.orderNumber).toMatch(/^CK-[0-9A-Z]+-[0-9A-F]{6}$/)
    expect(state.airtableRecords).toHaveLength(1)
    expect(state.airtableRecords[0]).toMatchObject({
      'Order Number': json.orderNumber,
      Status: 'Payment Confirmed',
      'Transaction Hash': TX,
      'Wallet Address': WALLET,
      'Shipping Cost': 12,
      'Review Notes': '',
    })
    expect(state.airtableRecords[0].NFTs).toContain('Token #7')
  })

  it('uses two order-store requests for an order: one read, one write', async () => {
    const state = paidState()
    useNetwork(state)
    await post(body())
    expect(storeCalls(state)).toEqual(['GET', 'POST'])
  })

  it('returns the existing order when the same payment is submitted again', async () => {
    const state = paidState()
    useNetwork(state)
    const first = await post(body())
    const second = await post(body())
    expect(second.status).toBe(200)
    expect(second.json).toMatchObject({ orderNumber: first.json.orderNumber, duplicate: true })
    expect(state.airtableRecords).toHaveLength(1)
    // The retry costs one read and writes nothing.
    expect(storeCalls(state)).toEqual(['GET', 'POST', 'GET'])
  })

  it('saves an underpaid order as Needs Review rather than losing it', async () => {
    const state = paidState({ transactions: { [TX]: shippingPayment(WALLET, 0.0005) } })
    useNetwork(state)
    const { status } = await post(body())
    expect(status).toBe(200)
    expect(state.airtableRecords[0].Status).toBe('Needs Review')
    expect(String(state.airtableRecords[0]['Review Notes'])).toContain('expected about')
  })

  it('flags an order for a token the paying wallet does not own', async () => {
    const state = paidState({ tokens: { [NFC]: { tokenId: 7, owner: OTHER } } })
    useNetwork(state)
    await post(body())
    expect(state.airtableRecords[0].Status).toBe('Needs Review')
    expect(String(state.airtableRecords[0]['Review Notes'])).toContain('does not own')
  })

  it('flags a second order for an NFC ID that already has one', async () => {
    const TX2 = '0x' + '22'.repeat(32)
    const state = paidState()
    state.transactions[TX2] = shippingPayment(WALLET, 0.004)
    useNetwork(state)
    const first = await post(body())
    await post(body({ transactionHash: TX2 }))
    expect(state.airtableRecords).toHaveLength(2)
    expect(String(state.airtableRecords[1]['Review Notes'])).toContain(first.json.orderNumber)
  })

  it('still saves the order when the table lacks the payment columns', async () => {
    const state = paidState({ airtableColumns: new Set(LEGACY_COLUMNS) })
    useNetwork(state)
    const { status } = await post(body())
    expect(status).toBe(200)
    expect(String(state.airtableRecords[0]['Special Instructions'])).toContain(`tx=${TX}`)
  })

  it('asks the client to retry while the payment is unconfirmed, and saves nothing', async () => {
    const state = paidState({ transactions: { [TX]: shippingPayment(WALLET, 0.004, 'pending') } })
    useNetwork(state)
    const { status, json } = await post(body())
    expect(status).toBe(409)
    expect(json).toMatchObject({ code: 'payment_pending', retryable: true })
    expect(state.airtableRecords).toHaveLength(0)
  })

  it('does not touch the order store while the payment is unconfirmed, however often the page asks', async () => {
    const state = paidState({ transactions: { [TX]: shippingPayment(WALLET, 0.004, 'pending') } })
    useNetwork(state)
    for (let i = 0; i < 5; i++) await post(body())
    expect(storeCalls(state)).toEqual([])
  })

  it.each([
    ['a payment from another wallet', { [TX]: shippingPayment(OTHER, 0.004) }, 'payment_invalid'],
    ['a transaction to another address', { [TX]: { ...shippingPayment(WALLET, 0.004), to: OTHER } }, 'payment_invalid'],
    ['a reverted payment', { [TX]: shippingPayment(WALLET, 0.004, 'reverted') }, 'payment_failed'],
  ])('refuses %s without saving', async (_label, transactions, code) => {
    const state = paidState({ transactions })
    useNetwork(state)
    const { status, json } = await post(body())
    expect(status).toBe(422)
    expect(json.code).toBe(code)
    expect(json.retryable).toBeUndefined()
    expect(state.airtableRecords).toHaveLength(0)
    expect(storeCalls(state)).toEqual([])
  })

  it('asks for a retry when the chain cannot be read', async () => {
    const state = paidState({ rpcDown: true })
    useNetwork(state)
    const { status, json } = await post(body())
    expect(status).toBe(503)
    expect(json.retryable).toBe(true)
    expect(state.airtableRecords).toHaveLength(0)
  })

  it('asks for a retry, without claiming success, when the order cannot be stored', async () => {
    const state = paidState({ airtableStatus: 403 })
    useNetwork(state)
    const { status, json } = await post(body())
    expect(status).toBe(502)
    expect(json).toMatchObject({ code: 'store_unavailable', retryable: true })
    expect(json.success).toBeUndefined()
  })

  it('reports an error, not success, when storage is not configured', async () => {
    const state = paidState()
    useNetwork(state, false)
    const { status, json } = await post(body())
    expect(status).toBe(503)
    expect(json.success).toBeUndefined()
    expect(state.calls).toHaveLength(0)
  })

  it('rejects malformed input before contacting anything', async () => {
    const state = paidState()
    useNetwork(state)
    expect((await post('{not json')).status).toBe(400)
    expect((await post(body({ transactionHash: 'nope' }))).status).toBe(400)
    expect((await post(body({ mintedNFTs: [] }))).status).toBe(400)
    expect((await post('x'.repeat(30_000))).status).toBe(413)
    expect(state.calls).toHaveLength(0)
  })

  it('does not echo internal error detail', async () => {
    const state = paidState({ airtableStatus: 403 })
    useNetwork(state)
    const { json } = await post(body())
    expect(Object.keys(json).sort()).toEqual(['code', 'error', 'retryable'])
    expect(JSON.stringify(json)).not.toMatch(/airtable|403|details/i)
  })

  it('rate limits repeated requests from one address', async () => {
    useNetwork(paidState())
    let last = 0
    for (let i = 0; i < 21; i++) last = (await post(body({ transactionHash: 'nope' }), '198.51.100.9')).status
    expect(last).toBe(429)
  })
})
