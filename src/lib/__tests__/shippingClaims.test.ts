import { beforeEach, describe, expect, it } from 'vitest'
import { EMPTY_SHIPPING_INFO } from '@/lib/orderTypes'
import {
  CLAIMS_STORAGE_KEY,
  completeOrder,
  confirmMint,
  getDraft,
  getOpenClaims,
  getOrderNumbers,
  normaliseNfcId,
  recordMint,
  removeMint,
  saveDraft,
  updateClaimNfts,
  type ClaimStorage,
} from '@/lib/shippingClaims'

function memoryStorage(): ClaimStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) }
}

const WALLET = '0x' + 'Aa'.repeat(20)
const OTHER = '0x' + 'bb'.repeat(20)
const TX1 = '0x' + '11'.repeat(32)
const TX2 = '0x' + '22'.repeat(32)
const NFC1 = '0x' + 'a1'.repeat(32)
const NFC2 = '0x' + 'b2'.repeat(32)
const nft = (nfcId: string) => ({ nfcId, tokenUri: 'QmExample', birthday: 1 })

describe('shipping claims store', () => {
  let storage: ReturnType<typeof memoryStorage>
  beforeEach(() => { storage = memoryStorage() })

  it('records a mint against the wallet and lists it as open', () => {
    recordMint(storage, { mintTxHash: TX1.toUpperCase().replace('0X', '0x'), wallet: WALLET, nfts: [nft(NFC1.slice(2).toUpperCase())] })
    const open = getOpenClaims(storage, WALLET.toLowerCase())
    expect(open).toHaveLength(1)
    expect(open[0]).toMatchObject({ mintTxHash: TX1, wallet: WALLET.toLowerCase(), confirmed: false })
    expect(open[0].nfts[0].nfcId).toBe(NFC1)
    expect(getOpenClaims(storage, OTHER)).toHaveLength(0)
  })

  it('does not duplicate a mint recorded twice, and keeps it confirmed', () => {
    recordMint(storage, { mintTxHash: TX1, wallet: WALLET, nfts: [nft(NFC1)], confirmed: true })
    recordMint(storage, { mintTxHash: TX1, wallet: WALLET, nfts: [nft(NFC1)] })
    expect(getOpenClaims(storage, WALLET)).toHaveLength(1)
    expect(getOpenClaims(storage, WALLET)[0].confirmed).toBe(true)
  })

  it('confirms and removes mints', () => {
    recordMint(storage, { mintTxHash: TX1, wallet: WALLET, nfts: [nft(NFC1)] })
    confirmMint(storage, TX1)
    expect(getOpenClaims(storage, WALLET)[0].confirmed).toBe(true)
    removeMint(storage, TX1)
    expect(getOpenClaims(storage, WALLET)).toHaveLength(0)
  })

  it('adds metadata fetched later', () => {
    recordMint(storage, { mintTxHash: TX1, wallet: WALLET, nfts: [nft(NFC1)] })
    updateClaimNfts(storage, [{ ...nft(NFC1), name: 'Genesis', image: 'https://example.com/a.png' }])
    expect(getOpenClaims(storage, WALLET)[0].nfts[0]).toMatchObject({ name: 'Genesis', image: 'https://example.com/a.png' })
  })

  it('closes every mint an order covers and clears the draft', () => {
    recordMint(storage, { mintTxHash: TX1, wallet: WALLET, nfts: [nft(NFC1)] })
    recordMint(storage, { mintTxHash: TX2, wallet: WALLET, nfts: [nft(NFC2)] })
    saveDraft(storage, { wallet: WALLET, form: EMPTY_SHIPPING_INFO, payment: { txHash: TX2, from: WALLET, nfcIds: [NFC1], sentAt: 1 } })
    expect(getDraft(storage, WALLET)?.payment?.txHash).toBe(TX2)

    completeOrder(storage, WALLET, [NFC1], 'CK-1')

    expect(getOpenClaims(storage, WALLET).map(c => c.mintTxHash)).toEqual([TX2])
    expect(getOrderNumbers(storage, WALLET)).toEqual(['CK-1'])
    expect(getDraft(storage, WALLET)).toBeNull()
  })

  it('keeps one draft per wallet', () => {
    saveDraft(storage, { wallet: WALLET, form: { ...EMPTY_SHIPPING_INFO, city: 'A' } })
    saveDraft(storage, { wallet: WALLET, form: { ...EMPTY_SHIPPING_INFO, city: 'B' } })
    expect(getDraft(storage, WALLET)?.form.city).toBe('B')
  })

  it('survives missing storage and corrupt data', () => {
    expect(getOpenClaims(null, WALLET)).toEqual([])
    recordMint(null, { mintTxHash: TX1, wallet: WALLET, nfts: [] })
    storage.data.set(CLAIMS_STORAGE_KEY, '{not json')
    expect(getOpenClaims(storage, WALLET)).toEqual([])
    storage.data.set(CLAIMS_STORAGE_KEY, JSON.stringify({ version: 99 }))
    expect(getOrderNumbers(storage, WALLET)).toEqual([])
  })
})

describe('normaliseNfcId', () => {
  it('adds the prefix and lower-cases a bytes32 value, and leaves other formats alone', () => {
    expect(normaliseNfcId('A1'.repeat(32))).toBe(NFC1)
    expect(normaliseNfcId(NFC1)).toBe(NFC1)
    expect(normaliseNfcId(' 04A1B2C3 ')).toBe('04A1B2C3')
  })
})
