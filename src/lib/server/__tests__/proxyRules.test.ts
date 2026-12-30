import { describe, expect, it } from 'vitest'
import { classifyIpfsContentType, resolveIpfsPath, resolveOpenSeaPath, resolveOpenSeaQuery } from '@/lib/server/proxyRules'

const KAIJU = '0x102c527714ab7e652630cac7a30abb482b041fd0'
const WALLET = '0x' + 'aB'.repeat(20)
const CID_V0 = 'Qm' + 'a'.repeat(44)
const CID_V1 = 'bafy' + 'b'.repeat(55)

describe('resolveOpenSeaPath', () => {
  it('allows the three requests the site makes', () => {
    expect(resolveOpenSeaPath(['collections', 'cryptokaiju'])).toBe('collections/cryptokaiju')
    expect(resolveOpenSeaPath(['chain', 'ethereum', 'contract', KAIJU.toUpperCase().replace('0X', '0x'), 'nfts', '42'])).toBe(
      `chain/ethereum/contract/${KAIJU}/nfts/42`
    )
    expect(resolveOpenSeaPath(['chain', 'ethereum', 'account', WALLET, 'nfts'])).toBe(
      `chain/ethereum/account/${WALLET.toLowerCase()}/nfts`
    )
  })

  it.each([
    [['collections', 'some-other-collection']],
    [['chain', 'ethereum', 'contract', '0x' + '1'.repeat(40), 'nfts', '1']],
    [['chain', 'polygon', 'contract', KAIJU, 'nfts', '1']],
    [['chain', 'ethereum', 'contract', KAIJU, 'nfts', '1; drop']],
    [['chain', 'ethereum', 'account', 'not-an-address', 'nfts']],
    [['chain', 'ethereum', 'account', '..', 'nfts']],
    [['orders', 'ethereum', 'seaport', 'listings']],
    [['collections', 'cryptokaiju', 'stats', 'extra']],
    [[]],
  ])('refuses %j', segments => {
    expect(resolveOpenSeaPath(segments)).toBeNull()
  })
})

describe('resolveOpenSeaQuery', () => {
  it('caps the page size and passes a well-formed cursor', () => {
    expect(resolveOpenSeaQuery(new URLSearchParams('limit=500&next=abc_DEF-123%3D')).toString()).toBe('limit=100&next=abc_DEF-123%3D')
  })

  it('replaces an invalid page size and drops everything else', () => {
    expect(resolveOpenSeaQuery(new URLSearchParams('limit=-4&collection=x&next=bad cursor!')).toString()).toBe('limit=50')
    expect(resolveOpenSeaQuery(new URLSearchParams('')).toString()).toBe('')
  })
})

describe('resolveIpfsPath', () => {
  it('accepts a CID, with or without a file path', () => {
    expect(resolveIpfsPath([CID_V0])).toBe(CID_V0)
    expect(resolveIpfsPath([CID_V1, 'images', '12.png'])).toBe(`${CID_V1}/images/12.png`)
  })

  it.each([
    [['not-a-cid']],
    [['..', CID_V0]],
    [[CID_V0, '..', 'secret']],
    [[CID_V0, 'a/b']],
    [[CID_V0, 'a', 'b', 'c', 'd']],
    [['https:', 'example.com']],
    [[]],
  ])('refuses %j', segments => {
    expect(resolveIpfsPath(segments)).toBeNull()
  })
})

describe('classifyIpfsContentType', () => {
  it('recognises the types the proxy serves', () => {
    expect(classifyIpfsContentType('image/png')).toBe('image')
    expect(classifyIpfsContentType('IMAGE/JPEG; charset=binary')).toBe('image')
    expect(classifyIpfsContentType('image/svg+xml')).toBe('svg')
    expect(classifyIpfsContentType('application/json; charset=utf-8')).toBe('json')
  })

  it('treats everything else as unknown', () => {
    expect(classifyIpfsContentType('text/html')).toBe('unknown')
    expect(classifyIpfsContentType('application/javascript')).toBe('unknown')
    expect(classifyIpfsContentType(null)).toBe('unknown')
  })
})
