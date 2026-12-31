// The browser lookup service, end to end: the real service code, the real
// read client and Multicall3 encoding, against a stand-in for this site's
// read endpoint (backed by a stand-in contract) and stand-in metadata hosts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeKaijuContract, OWNER_A, nfcAsText } from './fakeKaijuContract'
import { ErrorType } from '@/lib/utils/errorHandling'
import { KAIJU_NFT_ADDRESS, decodeAggregate3, encodeAggregate3 } from '@/lib/kaijuAbi'

const chain = { contract: new FakeKaijuContract(), calls: 0 }

/** What /api/chain/read/ does, with the stand-in contract as the chain. */
async function chainEndpoint(init?: RequestInit): Promise<Response> {
  chain.calls++
  if (chain.contract.hang) return new Promise(() => {})
  if (chain.contract.failure) throw chain.contract.failure
  const { calls } = JSON.parse(String(init?.body)) as { calls: string[] }
  const answer = chain.contract.aggregate3(encodeAggregate3(KAIJU_NFT_ADDRESS, calls))
  return Response.json({ results: decodeAggregate3(answer, calls.length) })
}

const NFC_1600 = '045717BA4E6E80'
const NFC_DIGITS = '04123456789010'

/** Requests made for metadata and to OpenSea, and how many ran at once. */
const web = { urls: [] as string[], running: 0, most: 0, metadataDown: false, openSeaDown: false }

async function loadService() {
  vi.resetModules()
  return (await import('@/lib/services/BlockchainCryptoKaijuService')).default
}

beforeEach(() => {
  chain.contract = new FakeKaijuContract()
    .mint(0, { nfc: nfcAsText('042546AAE25680') })
    .mint(7, { nfc: nfcAsText(NFC_DIGITS) })
    .mint(1600, { nfc: nfcAsText(NFC_1600), uri: 'https://cryptokaiju.mypinata.cloud/ipfs/QmMeta1600' })
  chain.calls = 0
  Object.assign(web, { urls: [], running: 0, most: 0, metadataDown: false, openSeaDown: false })

  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = String(input)
    if (url === '/api/chain/read/') return chainEndpoint(init)
    web.urls.push(url)
    web.most = Math.max(web.most, ++web.running)
    await new Promise(resolve => setTimeout(resolve, 1))
    web.running--

    if (url.startsWith('/api/opensea/')) {
      if (web.openSeaDown) return new Response('down', { status: 502 })
      const tokenId = url.split('/').pop()
      return Response.json({ nft: { identifier: tokenId, name: `OpenSea Kaiju ${tokenId}`, image_url: 'https://example.com/os.png', traits: [{ trait_type: 'Batch', value: 'Genesis' }] } })
    }
    if (web.metadataDown) return new Response('down', { status: 504 })
    return Response.json({ name: 'Uri', description: 'A vinyl Kaiju.', image: 'ipfs://QmArt', attributes: { batch: 'Genesis', colour: 'Green' } })
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('looking up one Kaiju', () => {
  it('returns the contract data with the metadata, without asking OpenSea', async () => {
    const service = await loadService()
    const { nft, openSeaData } = await service.getByTokenId('1600')

    expect(nft).toEqual({
      tokenId: '1600',
      nfcId: NFC_1600,
      owner: OWNER_A,
      tokenURI: 'https://cryptokaiju.mypinata.cloud/ipfs/QmMeta1600',
      birthDate: 1_600_000_000,
      batch: 'Genesis',
      ipfsData: { name: 'Uri', description: 'A vinyl Kaiju.', image: 'ipfs://QmArt', attributes: { batch: 'Genesis', colour: 'Green' } },
    })
    expect(openSeaData).toBeNull()
    expect(chain.calls).toBe(1)
    expect(web.urls).toEqual(['https://cryptokaiju.mypinata.cloud/ipfs/QmMeta1600'])
    // Plain data only: it can be stored and read back unchanged.
    expect(JSON.parse(JSON.stringify(nft))).toEqual(nft)
  })

  it('finds token 0, and a Kaiju by an NFC ID made only of digits', async () => {
    const service = await loadService()
    expect((await service.getByTokenId('0')).nft.tokenId).toBe('0')
    expect((await service.searchTokens('0'))[0].nft.tokenId).toBe('0')
    expect((await service.searchTokens(NFC_DIGITS))[0].nft).toMatchObject({ tokenId: '7', nfcId: NFC_DIGITS })
    expect((await service.searchTokens(' 045717ba4e6e80 '))[0].nft.tokenId).toBe('1600')
  })

  it('reports a token the contract does not have as not found, and does not retry it', async () => {
    const service = await loadService()
    chain.contract.burn(1600)
    await expect(service.getByTokenId('1600')).rejects.toMatchObject({ type: ErrorType.NOT_FOUND, retryable: false })
    await expect(service.getByTokenId('4242')).rejects.toMatchObject({ type: ErrorType.NOT_FOUND, retryable: false })
    await expect(service.getByNFCId(NFC_1600)).rejects.toMatchObject({ type: ErrorType.NOT_FOUND, retryable: false })
    await expect(service.searchTokens('04FFFFFFFFFFFF')).rejects.toMatchObject({ type: ErrorType.NOT_FOUND })
    expect(web.urls).toEqual([])
  })

  it('reports an unreachable chain as an outage, whatever the error says', async () => {
    const service = await loadService()
    for (const failure of [new TypeError('Failed to fetch'), new Error('404 Not Found'), new Error('execution reverted'), new Error('429')]) {
      chain.contract.failure = failure
      await expect(service.getByTokenId('1600')).rejects.toMatchObject({ type: ErrorType.NETWORK, retryable: true })
      await expect(service.searchTokens(NFC_1600)).rejects.toMatchObject({ type: ErrorType.NETWORK, retryable: true })
    }
    // Nothing wrong was remembered: the next lookup works.
    chain.contract.failure = null
    expect((await service.getByTokenId('1600')).nft.tokenId).toBe('1600')
  })

  it('gives up on a chain request that never answers', async () => {
    vi.useFakeTimers()
    const service = await loadService()
    chain.contract.hang = true
    const lookup = service.getByTokenId('1600')
    const outcome = expect(lookup).rejects.toMatchObject({ type: ErrorType.NETWORK, retryable: true })
    await vi.advanceTimersByTimeAsync(8000)
    await outcome
  })

  it.each(['1.5', 'abc!', '', '-3'])('rejects the input %j without asking the chain', async input => {
    const service = await loadService()
    await expect(service.searchTokens(input)).rejects.toMatchObject({ type: ErrorType.VALIDATION, retryable: false })
    await expect(service.getByTokenId(input)).rejects.toMatchObject({ type: ErrorType.VALIDATION, retryable: false })
    expect(chain.calls).toBe(0)
  })

  it('falls back to OpenSea only when the metadata file cannot be read', async () => {
    const service = await loadService()
    web.metadataDown = true
    const { nft, openSeaData } = await service.getByTokenId('1600')
    expect(openSeaData?.name).toBe('OpenSea Kaiju 1600')
    expect(nft.ipfsData).toMatchObject({ name: 'OpenSea Kaiju 1600', image: 'https://example.com/os.png' })
    expect(nft.batch).toBe('Genesis')
    expect(web.urls.at(-1)).toBe('/api/opensea/chain/ethereum/contract/0x102c527714ab7e652630cac7a30abb482b041fd0/nfts/1600')
  })

  it('shows the token with no invented details when nothing else can be loaded', async () => {
    const service = await loadService()
    web.metadataDown = true
    web.openSeaDown = true
    const { nft, openSeaData } = await service.getByTokenId('1600')
    expect(openSeaData).toBeNull()
    expect(nft).toEqual({ tokenId: '1600', nfcId: NFC_1600, owner: OWNER_A, tokenURI: 'https://cryptokaiju.mypinata.cloud/ipfs/QmMeta1600', birthDate: 1_600_000_000 })
  })

  it('makes one chain request for lookups of the same token made together, and remembers the answer', async () => {
    const service = await loadService()
    const results = await Promise.all([service.getByTokenId('1600'), service.getByTokenId('1600'), service.getByTokenId('1600')])
    expect(results.map(result => result.nft.tokenId)).toEqual(['1600', '1600', '1600'])
    await service.getByTokenId('1600')
    expect(chain.calls).toBe(1)
    expect(web.urls).toHaveLength(1)
  })
})

describe("loading a wallet's collection", () => {
  it('lists all of a wallet that holds more than 1,000, a few metadata files at a time, without OpenSea', async () => {
    chain.contract = new FakeKaijuContract()
    for (let id = 0; id < 1200; id++) chain.contract.mint(id, { nfc: nfcAsText(`04${String(id).padStart(12, '0')}`) })
    const service = await loadService()

    const kaijus = await service.getTokensForAddress(OWNER_A)
    expect(kaijus).toHaveLength(1200)
    expect(kaijus[1199]).toMatchObject({ tokenId: '1199', nfcId: '04000000001199', owner: OWNER_A, ipfsData: { name: 'Uri' } })
    expect(chain.calls).toBe(1 + 6) // the list, then 1,200 details in batches of 200
    expect(web.urls).toHaveLength(1200)
    expect(web.most).toBeGreaterThan(1)
    expect(web.most).toBeLessThanOrEqual(6)
    expect(web.urls.some(url => url.includes('opensea'))).toBe(false)
  })

  it('treats the same address in another letter case as the same wallet', async () => {
    const service = await loadService()
    const first = await service.getTokensForAddress(OWNER_A)
    const calls = chain.calls
    const again = await service.getTokensForAddress(OWNER_A.toUpperCase().replace('0X', '0x'))
    expect(again).toEqual(first)
    expect(chain.calls).toBe(calls)
  })

  it('still lists a Kaiju whose metadata cannot be loaded, with nothing made up', async () => {
    const service = await loadService()
    web.metadataDown = true
    const kaijus = await service.getTokensForAddress(OWNER_A)
    expect(kaijus.map(kaiju => kaiju.tokenId)).toEqual(['0', '7', '1600'])
    expect(kaijus.every(kaiju => kaiju.ipfsData === undefined && kaiju.batch === undefined)).toBe(true)
    expect(web.urls.some(url => url.includes('opensea'))).toBe(false)
  })

  it('reports an outage as an outage, not as an empty collection', async () => {
    const service = await loadService()
    chain.contract.failure = new TypeError('Failed to fetch')
    await expect(service.getTokensForAddress(OWNER_A)).rejects.toMatchObject({ type: ErrorType.NETWORK, retryable: true })
    await expect(service.getTokensForAddress('not an address')).rejects.toMatchObject({ type: ErrorType.VALIDATION })
  })
})

describe('a collection shows before its details have loaded', () => {
  const PRIMARY = 'https://cryptokaiju.mypinata.cloud/ipfs/'
  const uri = (name: string) => `${PRIMARY}${name}`
  /** How each metadata address answers: a body, 'missing' (404), or 'never'. */
  let answers: Record<string, unknown>
  let asked: string[]

  beforeEach(() => {
    chain.contract = new FakeKaijuContract()
      .mint(1, { nfc: nfcAsText('04000000000001'), uri: uri('QmOne') })
      .mint(2, { nfc: nfcAsText('04000000000002'), uri: uri('QmGone') })
      .mint(3, { nfc: nfcAsText('04000000000003'), uri: uri('QmThree') })
    answers = {}
    asked = []
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === '/api/chain/read/') return chainEndpoint(init)
      asked.push(url)
      const answer = answers[url]
      if (answer === 'never') {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('timed out', 'TimeoutError')))
        })
      }
      if (answer === undefined || answer === 'missing') return new Response('not found', { status: 404 })
      return Response.json(answer)
    })
  })

  it('lists every Kaiju as soon as the contract answers, then fills in names as they arrive', async () => {
    answers[uri('QmOne')] = { name: 'One' }
    answers[uri('QmThree')] = { name: 'Three' }
    const service = await loadService()
    const seen: Array<{ names: Array<string | undefined>; loading: string[] }> = []

    const kaijus = await service.getTokensForAddress(OWNER_A, progress => {
      seen.push({ names: progress.kaijus.map(kaiju => kaiju.ipfsData?.name), loading: progress.loadingDetails })
    })

    // First report: all three, by token ID only, before any metadata request.
    expect(seen[0]).toEqual({ names: [undefined, undefined, undefined], loading: ['1', '2', '3'] })
    // Last report: nothing still loading, and the one with no file has nothing made up.
    expect(seen[seen.length - 1]).toEqual({ names: ['One', undefined, 'Three'], loading: [] })
    expect(kaijus.map(kaiju => kaiju.tokenId)).toEqual(['1', '2', '3'])
    expect(kaijus[1].ipfsData).toBeUndefined()
  })

  it('does not hold the other Kaiju back for a file that never arrives', async () => {
    vi.useFakeTimers()
    answers[uri('QmOne')] = { name: 'One' }
    answers[uri('QmThree')] = { name: 'Three' }
    answers[uri('QmGone')] = 'never'
    answers['/api/ipfs/QmGone/'] = 'never'
    const service = await loadService()
    let latest: { names: Array<string | undefined>; loading: string[] } | null = null
    let finished = false
    const load = service
      .getTokensForAddress(OWNER_A, progress => {
        latest = { names: progress.kaijus.map(kaiju => kaiju.ipfsData?.name), loading: progress.loadingDetails }
      })
      .then(() => (finished = true))

    await vi.advanceTimersByTimeAsync(500)
    expect(latest).toEqual({ names: ['One', undefined, 'Three'], loading: ['2'] })
    expect(finished).toBe(false)

    // The proxy is asked alongside the gateway once the gateway has been slow, not after it gives up.
    expect(asked).not.toContain('/api/ipfs/QmGone/')
    await vi.advanceTimersByTimeAsync(1_000)
    expect(asked).toContain('/api/ipfs/QmGone/')

    // Both give up well inside a quarter of a minute (it used to take about 25 seconds).
    await vi.advanceTimersByTimeAsync(12_000)
    await load
    expect(latest).toEqual({ names: ['One', undefined, 'Three'], loading: [] })
  })

  it('asks the site proxy at once when the gateway says it does not have the file', async () => {
    answers['/api/ipfs/QmGone/'] = { name: 'From the proxy' }
    answers[uri('QmOne')] = { name: 'One' }
    answers[uri('QmThree')] = { name: 'Three' }
    const service = await loadService()
    const kaijus = await service.getTokensForAddress(OWNER_A)
    expect(kaijus[1].ipfsData?.name).toBe('From the proxy')
    // No browser-side request to the public gateways: the proxy asks them from the server.
    expect(asked.some(url => /gateway\.pinata\.cloud|ipfs\.io/.test(url))).toBe(false)
  })

  it('does not ask again, for a while, for a file nobody had', async () => {
    const service = await loadService()
    await service.getTokensForAddress(OWNER_A)
    const first = asked.filter(url => url.includes('QmGone')).length
    expect(first).toBe(2) // the gateway, then the proxy

    // A fresh look at the same token (its page, say) does not wait on the file again.
    const again = await service.getByTokenId('2').catch(() => null)
    expect(asked.filter(url => url.includes('QmGone'))).toHaveLength(first)
    expect(again?.nft.tokenId).toBe('2')
  })

  it('gives someone who starts watching part-way through what is already known', async () => {
    vi.useFakeTimers()
    answers[uri('QmOne')] = { name: 'One' }
    answers[uri('QmThree')] = 'never'
    answers['/api/ipfs/QmThree/'] = 'never'
    const service = await loadService()
    const first = service.getTokensForAddress(OWNER_A, () => {})
    await vi.advanceTimersByTimeAsync(600)

    const late: string[][] = []
    const second = service.getTokensForAddress(OWNER_A, progress => late.push(progress.loadingDetails))
    expect(late[0]).toEqual(['3'])

    await vi.advanceTimersByTimeAsync(15_000)
    expect(await first).toEqual(await second)
    expect(late[late.length - 1]).toEqual([])
  })

  it('carries on loading when the page watching it throws', async () => {
    answers[uri('QmOne')] = { name: 'One' }
    const service = await loadService()
    const kaijus = await service.getTokensForAddress(OWNER_A, () => {
      throw new Error('render failed')
    })
    expect(kaijus).toHaveLength(3)
  })
})
