import { describe, expect, it } from 'vitest'
import { ipfsProxyPath } from '@/lib/ipfsUrl'

const CID = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG'

describe('ipfsProxyPath', () => {
  it('routes IPFS addresses through the site proxy with a trailing slash', () => {
    expect(ipfsProxyPath(`ipfs://${CID}`)).toBe(`/api/ipfs/${CID}/`)
    expect(ipfsProxyPath(`ipfs://ipfs/${CID}`)).toBe(`/api/ipfs/${CID}/`)
    expect(ipfsProxyPath(`https://gateway.example/ipfs/${CID}`)).toBe(`/api/ipfs/${CID}/`)
    expect(ipfsProxyPath(`https://gateway.example/ipfs/${CID}/art.png?x=1#y`)).toBe(`/api/ipfs/${CID}/art.png/`)
    expect(ipfsProxyPath(`ipfs://${CID}/`)).toBe(`/api/ipfs/${CID}/`)
  })

  it('returns null for anything else', () => {
    expect(ipfsProxyPath('https://example.com/art.png')).toBeNull()
    expect(ipfsProxyPath('ipfs://')).toBeNull()
    expect(ipfsProxyPath('')).toBeNull()
    expect(ipfsProxyPath(undefined)).toBeNull()
  })
})
