import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildOrderFields,
  createOrder,
  findOrderByTransaction,
  formulaString,
  OrderStoreConfigError,
  OrderStoreError,
  type OrderRecordInput,
} from '@/lib/server/airtableOrders'
import { createFetch, createState, LEGACY_COLUMNS, type FakeNetworkState } from '@/test/fakeNetwork'

const TX = '0x' + '11'.repeat(32)

const input: OrderRecordInput = {
  orderNumber: 'CK-TEST-1',
  status: 'Needs Review',
  shippingCostUSD: 25,
  paidEth: '0.008333',
  ethPriceUSD: 3000,
  reviewReasons: ['Example reason'],
  createdAt: '2026-01-01T00:00:00.000Z',
  order: {
    transactionHash: TX,
    walletAddress: '0x' + 'aa'.repeat(20),
    mintedNFTs: [{ nfcId: '04a1b2c3', name: 'Genesis', tokenUri: 'QmExample' }],
    shippingInfo: {
      firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '',
      address1: '1 Analytical Way', address2: '', city: 'Recife', state: 'PE', postalCode: '50000',
      country: 'OTHER', countryName: 'Brazil', specialInstructions: 'Ring twice',
    },
  },
}

function useNetwork(state: FakeNetworkState) {
  vi.stubGlobal('fetch', createFetch(state))
  vi.stubEnv('AIRTABLE_BASE_ID', 'appTest')
  vi.stubEnv('AIRTABLE_API_KEY', 'test-key')
}

describe('formulaString', () => {
  it('escapes quotes and backslashes', () => {
    expect(formulaString("a'b")).toBe("'a\\'b'")
    expect(formulaString('a\\b')).toBe("'a\\\\b'")
  })
})

describe('buildOrderFields', () => {
  it('writes the typed country name into the address', () => {
    expect(buildOrderFields(input).full['Shipping Address']).toBe('1 Analytical Way, Recife, PE, 50000, Brazil')
  })

  it('names each NFT with its printed NFC code and token ID', () => {
    const nfcId = '0x' + Buffer.from('04A1B2C3').toString('hex').padEnd(64, '0')
    const withToken: OrderRecordInput = {
      ...input,
      order: { ...input.order, mintedNFTs: [{ nfcId, name: 'Genesis', tokenUri: 'QmExample' }] },
      tokenIds: { [nfcId]: '1713' },
    }
    const { full, legacy } = buildOrderFields(withToken)
    expect(full.NFTs).toBe('Genesis (NFC: 04A1B2C3, Token #1713)')
    expect(legacy.NFTs).toBe(full.NFTs)
    expect(full['NFC IDs']).toBe(nfcId)
  })

  it('puts payment details in their own columns', () => {
    const { full } = buildOrderFields(input)
    expect(full).toMatchObject({
      Status: 'Needs Review',
      'Transaction Hash': TX,
      'Shipping Cost': 25,
      Currency: 'USD',
      'Amount Paid ETH': 0.008333,
      'Review Notes': 'Example reason',
    })
  })

  it('keeps the payment reference and review note in the original columns as a fallback', () => {
    const { legacy } = buildOrderFields(input)
    expect(Object.keys(legacy).every(name => LEGACY_COLUMNS.includes(name))).toBe(true)
    expect(legacy['Special Instructions']).toContain(`tx=${TX}`)
    expect(legacy['Special Instructions']).toContain('REVIEW NEEDED: Example reason')
    expect(legacy['Special Instructions']).toContain('Ring twice')
  })
})

describe('createOrder', () => {
  let state: FakeNetworkState
  beforeEach(() => { state = createState() })

  it('saves with the payment columns when the table has them', async () => {
    useNetwork(state)
    const saved = await createOrder(input)
    expect(saved.usedLegacyColumns).toBe(false)
    expect(state.airtableRecords[0]['Transaction Hash']).toBe(TX)
  })

  it('falls back to the original columns when the table has not been updated', async () => {
    state.airtableColumns = new Set(LEGACY_COLUMNS)
    useNetwork(state)
    const saved = await createOrder(input)
    expect(saved.usedLegacyColumns).toBe(true)
    expect(state.airtableRecords).toHaveLength(1)
    expect(String(state.airtableRecords[0]['Special Instructions'])).toContain(TX)
  })

  it('throws when Airtable refuses the request', async () => {
    state.airtableStatus = 403
    useNetwork(state)
    await expect(createOrder(input)).rejects.toBeInstanceOf(OrderStoreError)
    expect(state.airtableRecords).toHaveLength(0)
  })

  it('throws a configuration error when credentials are missing', async () => {
    vi.stubEnv('AIRTABLE_BASE_ID', '')
    vi.stubEnv('AIRTABLE_API_KEY', '')
    await expect(createOrder(input)).rejects.toBeInstanceOf(OrderStoreConfigError)
  })
})

describe('findOrderByTransaction', () => {
  it('finds an order saved with the payment columns', async () => {
    const state = createState()
    useNetwork(state)
    await createOrder(input)
    expect(await findOrderByTransaction(TX)).toBe('CK-TEST-1')
    expect(await findOrderByTransaction('0x' + '22'.repeat(32))).toBeNull()
  })

  it('finds an order saved with the original columns only', async () => {
    const state = createState({ airtableColumns: new Set(LEGACY_COLUMNS) })
    useNetwork(state)
    await createOrder(input)
    expect(await findOrderByTransaction(TX)).toBe('CK-TEST-1')
  })

  it('encodes the formula in the request URL', async () => {
    const state = createState()
    useNetwork(state)
    await findOrderByTransaction(TX)
    const url = state.calls[0].url
    expect(url).toContain('filterByFormula=')
    expect(url).not.toContain("'")
    expect(url).not.toContain(' ')
  })
})
