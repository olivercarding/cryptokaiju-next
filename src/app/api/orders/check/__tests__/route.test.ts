import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/orders/check/route'
import { resetRateLimits } from '@/lib/server/rateLimit'
import { createFetch, createState, type FakeNetworkState } from '@/test/fakeNetwork'

const NFC1 = '0x' + 'a1'.repeat(32)
const NFC2 = '0x' + 'b2'.repeat(32)

async function post(payload: unknown) {
  const request = new NextRequest('http://localhost/api/orders/check/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.5' },
    body: JSON.stringify(payload),
  })
  const response = await POST(request)
  return { status: response.status, json: (await response.json()) as Record<string, any> }
}

function useNetwork(state: FakeNetworkState, configured = true) {
  vi.stubGlobal('fetch', createFetch(state))
  vi.stubEnv('AIRTABLE_BASE_ID', configured ? 'appTest' : '')
  vi.stubEnv('AIRTABLE_API_KEY', configured ? 'test-key' : '')
}

describe('POST /api/orders/check', () => {
  beforeEach(() => {
    resetRateLimits()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('reports ready with nothing ordered for new tokens', async () => {
    useNetwork(createState())
    expect(await post({ nfcIds: [NFC1] })).toEqual({ status: 200, json: { ready: true, alreadyOrdered: [] } })
  })

  it('lists the NFC IDs that already have an order, and nothing else about it', async () => {
    const state = createState({
      airtableRecords: [{ 'Order Number': 'CK-1', Email: 'someone@example.com', 'NFC IDs': `${NFC1.toUpperCase()}, 0xother` }],
    })
    useNetwork(state)
    const { json } = await post({ nfcIds: [NFC1, NFC2] })
    expect(json).toEqual({ ready: true, alreadyOrdered: [NFC1] })
  })

  it('reports not ready when storage is not configured or not reachable', async () => {
    useNetwork(createState(), false)
    expect((await post({ nfcIds: [NFC1] })).json).toEqual({ ready: false, alreadyOrdered: [] })
    useNetwork(createState({ airtableStatus: 403 }))
    expect((await post({ nfcIds: [NFC1] })).json).toEqual({ ready: false, alreadyOrdered: [] })
  })

  it('rejects malformed input', async () => {
    useNetwork(createState())
    expect((await post({})).status).toBe(400)
    expect((await post({ nfcIds: [] })).status).toBe(400)
    expect((await post({ nfcIds: ["a') OR 1=1"] })).status).toBe(400)
  })
})
