import { describe, expect, it } from 'vitest'
import { findMintedTokenIds, KAIJU_NFT_ADDRESS, shapeReceipt, tokenUriToIpfsPath, type ReceiptLike } from '@/lib/mintLookup'

const WALLET = '0x' + 'Aa'.repeat(20)
const OTHER = '0x' + 'bb'.repeat(20)
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const topic = (value: string) => '0x' + value.toLowerCase().replace(/^0x/, '').padStart(64, '0')

const mintLog = (to: string, tokenId: number, address = KAIJU_NFT_ADDRESS) => ({
  address,
  topics: [TRANSFER, topic('0'), topic(to), topic(tokenId.toString(16))],
})

const receipt = (overrides: Partial<ReceiptLike> = {}): ReceiptLike => ({
  status: 'success',
  logs: [mintLog(WALLET, 1713), mintLog(WALLET, 1714)],
  ...overrides,
})

const lookup = (r: ReceiptLike) => findMintedTokenIds(r, WALLET)

describe('findMintedTokenIds', () => {
  it('returns the tokens minted to the wallet', () => {
    expect(lookup(receipt())).toEqual({ ok: true, tokenIds: [BigInt(1713), BigInt(1714)] })
  })

  it('ignores transfers to others, plain transfers and other contracts', () => {
    const logs = [
      mintLog(OTHER, 1),
      { address: KAIJU_NFT_ADDRESS, topics: [TRANSFER, topic(OTHER), topic(WALLET), topic('2')] },
      mintLog(WALLET, 3, '0x' + '99'.repeat(20)),
      mintLog(WALLET, 4),
    ]
    expect(lookup(receipt({ logs }))).toEqual({ ok: true, tokenIds: [BigInt(4)] })
  })

  it('explains why a transaction does not count', () => {
    expect(lookup(receipt({ status: 'reverted' }))).toEqual({ ok: false, reason: 'reverted' })
    expect(lookup(receipt({ logs: [mintLog(OTHER, 1)] }))).toEqual({ ok: false, reason: 'other_wallet' })
    expect(lookup(receipt({ logs: [] }))).toEqual({ ok: false, reason: 'not_a_mint' })
    expect(lookup(receipt({ logs: [mintLog(WALLET, 3, '0x' + '99'.repeat(20))] }))).toEqual({ ok: false, reason: 'not_a_mint' })
  })
})

describe('tokenUriToIpfsPath', () => {
  it('handles gateway URLs, ipfs:// URIs and bare CIDs', () => {
    expect(tokenUriToIpfsPath('https://gateway.example/ipfs/QmAbc?x=1')).toBe('QmAbc')
    expect(tokenUriToIpfsPath('ipfs://QmAbc/1.json')).toBe('QmAbc/1.json')
    expect(tokenUriToIpfsPath('QmAbc')).toBe('QmAbc')
  })
})

describe('shapeReceipt', () => {
  const raw = (status: unknown, logs: unknown = [{ ...mintLog(WALLET, 1713), data: '0x' }, { address: OTHER, topics: [TRANSFER], data: '0x' }]) => ({
    status,
    logs,
    blockNumber: '0x10',
  })

  it('turns a node receipt into the outcome and the Kaiju contract events', () => {
    const shaped = shapeReceipt(raw('0x1'))
    expect(shaped).toEqual({ status: 'success', logs: [mintLog(WALLET, 1713)] })
    expect(lookup(shaped as ReceiptLike)).toEqual({ ok: true, tokenIds: [BigInt(1713)] })
    expect(shapeReceipt(raw('0x0', []))).toEqual({ status: 'reverted', logs: [] })
  })

  it('gives no outcome for anything that is not clearly a receipt', () => {
    // A mint is dropped from this browser when its receipt says "reverted",
    // so an unreadable receipt must never be taken for one.
    for (const value of [null, 'receipt', {}, raw(undefined), raw('0x2'), raw(1), raw('0x1', null), raw('0x1', [{ address: KAIJU_NFT_ADDRESS }]), raw('0x1', [{ address: KAIJU_NFT_ADDRESS, topics: [1] }])]) {
      expect(shapeReceipt(value)).toBeNull()
    }
  })
})
