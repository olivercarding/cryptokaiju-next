import { describe, expect, it } from 'vitest'
import { MAX_NFTS_PER_ORDER, parseOrderRequest } from '@/lib/server/orderValidation'

const TX = '0x' + 'AB'.repeat(32)
const WALLET = '0x' + 'Cd'.repeat(20)

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    transactionHash: TX,
    walletAddress: WALLET,
    mintedNFTs: [{ nfcId: '04a1b2c3', name: 'Genesis Kaiju', tokenUri: 'QmExample' }],
    shippingInfo: {
      firstName: ' Ada ',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: '',
      address1: '1 Analytical Way',
      address2: '',
      city: 'London',
      state: '',
      postalCode: 'N1 1AA',
      country: 'GB',
      specialInstructions: 'Leave with the porter',
    },
    ...overrides,
  }
}

function shipping(overrides: Record<string, unknown>) {
  return validBody({ shippingInfo: { ...validBody().shippingInfo, ...overrides } })
}

describe('parseOrderRequest', () => {
  it('accepts a valid order and normalises hash, wallet and whitespace', () => {
    const result = parseOrderRequest(validBody())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.order.transactionHash).toBe(TX.toLowerCase())
    expect(result.order.walletAddress).toBe(WALLET.toLowerCase())
    expect(result.order.shippingInfo.firstName).toBe('Ada')
    expect(result.order.shippingInfo.countryName).toBe('')
  })

  it('ignores fields the server decides for itself', () => {
    const result = parseOrderRequest(validBody({ orderNumber: 'CK-1', status: 'Payment Confirmed', shippingCost: 0 }))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(Object.keys(result.order).sort()).toEqual(['mintedNFTs', 'shippingInfo', 'transactionHash', 'walletAddress'])
  })

  it.each([
    ['not an object', 'nope'],
    ['an array', []],
    ['null', null],
  ])('rejects a body that is %s', (_label, body) => {
    expect(parseOrderRequest(body).ok).toBe(false)
  })

  it('requires a well-formed transaction hash and wallet address', () => {
    expect(parseOrderRequest(validBody({ transactionHash: '0x123' })).ok).toBe(false)
    expect(parseOrderRequest(validBody({ transactionHash: undefined })).ok).toBe(false)
    expect(parseOrderRequest(validBody({ walletAddress: 'vitalik.eth' })).ok).toBe(false)
  })

  it('requires between one and the maximum number of NFTs', () => {
    expect(parseOrderRequest(validBody({ mintedNFTs: [] })).ok).toBe(false)
    const tooMany = Array.from({ length: MAX_NFTS_PER_ORDER + 1 }, (_, i) => ({ nfcId: `a${i}`, name: 'K', tokenUri: 'Qm' }))
    expect(parseOrderRequest(validBody({ mintedNFTs: tooMany })).ok).toBe(false)
  })

  it('rejects the same NFC ID listed twice, ignoring case', () => {
    const nfts = [
      { nfcId: '04A1B2C3', name: 'One', tokenUri: 'Qm1' },
      { nfcId: '04a1b2c3', name: 'Two', tokenUri: 'Qm2' },
    ]
    expect(parseOrderRequest(validBody({ mintedNFTs: nfts })).ok).toBe(false)
  })

  it('rejects NFC IDs with characters outside letters and digits', () => {
    const nfts = [{ nfcId: "04a1'); DROP", name: 'One', tokenUri: 'Qm1' }]
    expect(parseOrderRequest(validBody({ mintedNFTs: nfts })).ok).toBe(false)
  })

  it('requires name, email, address, city, postal code and country', () => {
    expect(parseOrderRequest(shipping({ firstName: '   ' })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ email: 'not-an-email' })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ address1: '' })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ city: '' })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ postalCode: '' })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ country: '' })).ok).toBe(false)
  })

  it('rejects over-long fields, control characters and non-string values', () => {
    expect(parseOrderRequest(shipping({ firstName: 'x'.repeat(81) })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ specialInstructions: 'x'.repeat(501) })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ city: 'Lon\u0000don' })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ phone: 12345 })).ok).toBe(false)
  })

  it('requires a typed country when OTHER is chosen', () => {
    expect(parseOrderRequest(shipping({ country: 'OTHER' })).ok).toBe(false)
    expect(parseOrderRequest(shipping({ country: 'OTHER', countryName: '  ' })).ok).toBe(false)
  })

  it('keeps a free-text country name for OTHER', () => {
    const result = parseOrderRequest(shipping({ country: 'OTHER', countryName: 'Brazil' }))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.order.shippingInfo.countryName).toBe('Brazil')
  })
})
