// The two chain endpoints as a browser sees them: status codes, caching and
// the limits on what may be asked.
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/chain/read/route'
import { GET } from '@/app/api/chain/stats/route'
import { resetRateLimits } from '@/lib/server/rateLimit'
import { KAIJU_NFT_ADDRESS, SELECTOR_TOTAL_SUPPLY } from '@/lib/kaijuAbi'
import { encodeAggregate3Answer, uint } from '@/lib/__tests__/multicallAnswer'

let upstream: (body: { method: string; params: any[] }) => Response
let upstreamRequests = 0

const rpcResult = (result: unknown) => Response.json({ jsonrpc: '2.0', id: 1, result })

async function read(payload: unknown, raw?: string) {
  const request = new NextRequest('http://localhost/api/chain/read/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
    body: raw ?? JSON.stringify(payload),
  })
  const response = await POST(request)
  return { status: response.status, cache: response.headers.get('cache-control'), json: (await response.json()) as Record<string, any> }
}

async function stats() {
  const response = await GET(new NextRequest('http://localhost/api/chain/stats/', { headers: { 'x-forwarded-for': '203.0.113.9' } }))
  return { status: response.status, cache: response.headers.get('cache-control'), json: (await response.json()) as Record<string, any> }
}

beforeEach(() => {
  resetRateLimits()
  upstreamRequests = 0
  upstream = () => rpcResult(encodeAggregate3Answer([uint(1713)]))
  vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
    upstreamRequests++
    return upstream(JSON.parse(String(init?.body)))
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('POST /api/chain/read/', () => {
  it('answers read calls, uncached', async () => {
    expect(await read({ type: 'calls', target: 'kaiju', calls: [SELECTOR_TOTAL_SUPPLY] })).toEqual({
      status: 200,
      cache: 'no-store',
      json: { results: [uint(1713)] },
    })
  })

  it('refuses anything that is not one of its two requests, without contacting the chain', async () => {
    expect((await read({ jsonrpc: '2.0', method: 'eth_sendRawTransaction', params: ['0x00'] })).status).toBe(400)
    expect((await read({ type: 'calls', target: '0x' + '11'.repeat(20), calls: [SELECTOR_TOTAL_SUPPLY] })).status).toBe(400)
    expect((await read(null, 'not json')).status).toBe(400)
    expect((await read(null, JSON.stringify({ type: 'calls', target: 'kaiju', calls: [], padding: 'x'.repeat(70_000) }))).status).toBe(413)
    expect(upstreamRequests).toBe(0)
  })

  it('answers 503, uncached, when the chain cannot be read', async () => {
    upstream = () => new Response('down', { status: 502 })
    expect(await read({ type: 'calls', target: 'kaiju', calls: [SELECTOR_TOTAL_SUPPLY] })).toEqual({
      status: 503,
      cache: 'no-store',
      json: { error: 'chain_unavailable' },
    })
  })

  it('slows down one address that asks too often', async () => {
    const statuses: number[] = []
    for (let index = 0; index < 95; index++) statuses.push((await read({ type: 'calls', target: 'kaiju', calls: [SELECTOR_TOTAL_SUPPLY] })).status)
    expect(statuses.slice(0, 90).every(status => status === 200)).toBe(true)
    expect(statuses.slice(90)).toEqual([429, 429, 429, 429, 429])
  })
})

describe('GET /api/chain/stats/', () => {
  it('answers with both numbers and lets the edge keep them briefly', async () => {
    upstream = body =>
      rpcResult(encodeAggregate3Answer([String(body.params[0].data).includes(KAIJU_NFT_ADDRESS.slice(2)) ? uint(1713) : uint(BigInt('60000000000000000'))]))
    const response = await stats()
    expect(response.status).toBe(200)
    expect(response.json).toEqual({ mintPriceWei: '60000000000000000', totalSupply: 1713 })
    expect(response.cache).toBe('public, max-age=0, s-maxage=15, stale-while-revalidate=15')
  })

  it('never lets an outage be kept as the answer', async () => {
    upstream = () => new Response('down', { status: 502 })
    expect(await stats()).toEqual({ status: 503, cache: 'no-store', json: { error: 'chain_unavailable' } })
  })
})
