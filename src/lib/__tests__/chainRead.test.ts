// The browser's read client: this site's endpoint first, the wallet
// provider's connection second, and an honest failure when neither answers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KAIJU_NFT_ADDRESS, MULTICALL3_ADDRESS, SELECTOR_MINT_PRICE, SELECTOR_TOTAL_SUPPLY } from '@/lib/kaijuAbi'
import { encodeAggregate3Answer, uint } from './multicallAnswer'

const HASH = '0x' + 'cd'.repeat(32)
// Matched by name: each test loads the modules afresh, so the class itself differs.
const UNAVAILABLE = { name: 'ChainUnavailableError' }
const PROVIDER = 'https://1.rpc.thirdweb.com/test-client'

type Handler = (init?: RequestInit) => Response | Promise<Response>
const seen: Array<{ url: string; init?: RequestInit }> = []
let site: Handler
let stats: Handler
let provider: Handler

const json = (body: unknown, status = 200) => Response.json(body, { status })
const rpcResult = (result: unknown) => json({ jsonrpc: '2.0', id: 1, result })
const hang = () => new Promise<Response>(() => {})
const to = (prefix: string) => seen.filter(request => request.url.startsWith(prefix))

async function load(clientId = 'test-client') {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_THIRDWEB_CLIENT_ID', clientId)
  return import('@/lib/chainRead')
}

beforeEach(() => {
  seen.length = 0
  site = () => json({ results: [uint(1)] })
  stats = () => json({ mintPriceWei: '60000000000000000', totalSupply: 1713 })
  provider = () => rpcResult(encodeAggregate3Answer([uint(2)]))
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = String(input)
    seen.push({ url, init })
    if (url === '/api/chain/read/') return site(init)
    if (url === '/api/chain/stats/') return stats(init)
    if (url === PROVIDER) return provider(init)
    throw new Error(`Unexpected request to ${url}`)
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('readCalls', () => {
  it('asks this site and does not contact the wallet provider when the site answers', async () => {
    const { readCalls } = await load()
    expect(await readCalls('kaiju', [SELECTOR_TOTAL_SUPPLY])).toEqual([uint(1)])
    expect(seen.map(request => request.url)).toEqual(['/api/chain/read/'])
    expect(JSON.parse(String(seen[0].init?.body))).toEqual({ type: 'calls', target: 'kaiju', calls: [SELECTOR_TOTAL_SUPPLY] })
  })

  it.each([
    ['is down', () => json({ error: 'chain_unavailable' }, 503)],
    ['is rate limiting', () => json({ error: 'too_many_requests' }, 429)],
    ['cannot be reached', () => { throw new TypeError('Failed to fetch') }],
    ['sends the wrong number of answers', () => json({ results: [] })],
    ['sends something that is not an answer', () => json({ results: [42] })],
  ] as Array<[string, Handler]>)('uses the wallet provider when this site %s', async (_name, handler) => {
    site = handler
    const { readCalls } = await load()
    expect(await readCalls('kaiju', [SELECTOR_TOTAL_SUPPLY])).toEqual([uint(2)])

    const [request] = to(PROVIDER)
    expect(new Headers(request.init?.headers).get('x-client-id')).toBe('test-client')
    const body = JSON.parse(String(request.init?.body))
    expect(body.method).toBe('eth_call')
    expect(body.params[0].to).toBe(MULTICALL3_ADDRESS)
    expect(body.params[0].data).toContain(KAIJU_NFT_ADDRESS.slice(2))
  })

  it('moves on to the wallet provider when this site does not answer in time', async () => {
    vi.useFakeTimers()
    site = hang
    const { readCalls } = await load()
    const reading = readCalls('kaiju', [SELECTOR_TOTAL_SUPPLY])
    await vi.advanceTimersByTimeAsync(6000)
    expect(await reading).toEqual([uint(2)])
  })

  it('fails as "chain unavailable" when neither answers', async () => {
    site = () => json({}, 503)
    provider = () => json({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'rate limited' } })
    const { readCalls } = await load()
    await expect(readCalls('kaiju', [SELECTOR_TOTAL_SUPPLY])).rejects.toMatchObject(UNAVAILABLE)
  })

  it('gives up when both hang, well inside a quarter of a minute', async () => {
    vi.useFakeTimers()
    site = hang
    provider = hang
    const { readCalls } = await load()
    const outcome = expect(readCalls('kaiju', [SELECTOR_TOTAL_SUPPLY])).rejects.toMatchObject(UNAVAILABLE)
    await vi.advanceTimersByTimeAsync(14_000)
    await outcome
  })

  it('works without a wallet client ID, and then never contacts the provider', async () => {
    const { readCalls } = await load('')
    expect(await readCalls('minter', [SELECTOR_MINT_PRICE])).toEqual([uint(1)])

    site = () => json({}, 503)
    await expect(readCalls('minter', [SELECTOR_MINT_PRICE])).rejects.toMatchObject(UNAVAILABLE)
    expect(seen.every(request => request.url === '/api/chain/read/')).toBe(true)
  })

  it('makes no request for an empty list', async () => {
    const { readCalls } = await load()
    expect(await readCalls('kaiju', [])).toEqual([])
    expect(seen).toEqual([])
  })
})

describe('readReceipt', () => {
  const shaped = { status: 'success', logs: [{ address: KAIJU_NFT_ADDRESS, topics: ['0x01'] }] }

  it('returns the receipt this site sends', async () => {
    site = () => json({ receipt: shaped })
    const { readReceipt } = await load()
    expect(await readReceipt(HASH)).toEqual(shaped)
  })

  it('takes "not mined yet" from this site as the answer', async () => {
    site = () => json({ receipt: null })
    const { readReceipt } = await load()
    expect(await readReceipt(HASH)).toBeNull()
    expect(to(PROVIDER)).toEqual([])
  })

  it('does not trust a receipt it cannot read, and asks the provider instead', async () => {
    site = () => json({ receipt: { status: 'maybe', logs: [] } })
    provider = () => rpcResult({ status: '0x0', logs: [] })
    const { readReceipt } = await load()
    expect(await readReceipt(HASH)).toEqual({ status: 'reverted', logs: [] })
  })

  it('never reports a transaction as failed because the chain could not be read', async () => {
    site = () => json({}, 503)
    provider = () => rpcResult({ logs: [] })
    const { readReceipt } = await load()
    await expect(readReceipt(HASH)).rejects.toMatchObject(UNAVAILABLE)
  })
})

describe('readStats', () => {
  it('returns the numbers this site sends', async () => {
    const { readStats } = await load()
    expect(await readStats()).toEqual({ mintPriceWei: BigInt('60000000000000000'), totalSupply: 1713 })
    expect(seen.map(request => request.url)).toEqual(['/api/chain/stats/'])
  })

  it('keeps a number the contract did not answer as null', async () => {
    stats = () => json({ mintPriceWei: null, totalSupply: 1713 })
    const { readStats } = await load()
    expect(await readStats()).toEqual({ mintPriceWei: null, totalSupply: 1713 })
  })

  it.each([
    ['a price of zero', { mintPriceWei: '0', totalSupply: 1 }],
    ['a price that is not a whole number', { mintPriceWei: '0.06', totalSupply: 1 }],
    ['a count that is not a number', { mintPriceWei: '1', totalSupply: '1713' }],
    ['a missing field', { totalSupply: 1 }],
  ])('does not show %s from this site: it reads through the provider instead', async (_name, body) => {
    stats = () => json(body)
    provider = init => {
      const data: string = JSON.parse(String(init?.body)).params[0].data
      return rpcResult(encodeAggregate3Answer([data.includes(KAIJU_NFT_ADDRESS.slice(2)) ? uint(1800) : uint(5)]))
    }
    const { readStats } = await load()
    expect(await readStats()).toEqual({ mintPriceWei: BigInt(5), totalSupply: 1800 })
  })

  it('fails, with no numbers, when nothing can be read', async () => {
    stats = () => json({}, 503)
    const { readStats } = await load('')
    await expect(readStats()).rejects.toMatchObject(UNAVAILABLE)
  })
})

describe('readFunds', () => {
  const ADDRESS = '0x' + 'ab'.repeat(20)

  it('returns the balance and gas price this site sends', async () => {
    site = init => {
      expect(JSON.parse(String(init?.body))).toEqual({ type: 'funds', address: ADDRESS })
      return json({ balanceWei: '10000000000000000', gasPriceWei: '1000000000' })
    }
    const { readFunds } = await load()
    expect(await readFunds(ADDRESS)).toEqual({ balanceWei: BigInt('10000000000000000'), gasPriceWei: BigInt('1000000000') })
    expect(to(PROVIDER)).toHaveLength(0)
  })

  it('keeps an empty wallet as zero', async () => {
    site = () => json({ balanceWei: '0', gasPriceWei: '7' })
    const { readFunds } = await load()
    expect((await readFunds(ADDRESS)).balanceWei).toBe(BigInt(0))
  })

  it.each([
    ['a balance that is not a whole number', { balanceWei: '0.5', gasPriceWei: '1' }],
    ['a negative balance', { balanceWei: '-1', gasPriceWei: '1' }],
    ['a gas price of zero', { balanceWei: '5', gasPriceWei: '0' }],
    ['a missing field', { balanceWei: '5' }],
  ])('does not use %s from this site: it reads through the provider instead', async (_name, body) => {
    site = () => json(body)
    provider = init => rpcResult(JSON.parse(String(init?.body)).method === 'eth_getBalance' ? '0x64' : '0x2')
    const { readFunds } = await load()
    expect(await readFunds(ADDRESS)).toEqual({ balanceWei: BigInt(100), gasPriceWei: BigInt(2) })
  })

  it('fails, with no balance, when nothing can be read', async () => {
    site = () => json({}, 503)
    provider = () => json({}, 500)
    const { readFunds } = await load()
    await expect(readFunds(ADDRESS)).rejects.toMatchObject(UNAVAILABLE)
  })

  it('works without a wallet client ID', async () => {
    site = () => json({ balanceWei: '1', gasPriceWei: '1' })
    const { readFunds } = await load('')
    expect(await readFunds(ADDRESS)).toEqual({ balanceWei: BigInt(1), gasPriceWei: BigInt(1) })
  })
})
