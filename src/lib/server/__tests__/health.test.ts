import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEPENDENCY_CHECKS,
  getHealthReport,
  resetHealthReport,
  runHealthChecks,
  type HealthCheck,
} from '@/lib/server/health'

const ok: HealthCheck = async () => 'ok'
const fixedNow = () => new Date('2027-01-01T00:00:00Z')

beforeEach(() => {
  resetHealthReport()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('runHealthChecks', () => {
  it('is ok only when every dependency is ok', async () => {
    expect(await runHealthChecks({ a: ok, b: ok }, 100, fixedNow)).toEqual({
      status: 'ok',
      checkedAt: '2027-01-01T00:00:00.000Z',
      checks: { a: 'ok', b: 'ok' },
    })
  })

  it('reports a dependency that throws, without its error text', async () => {
    const failing: HealthCheck = async () => {
      throw new Error('GET https://example.test/secret-path failed with key abc123')
    }
    const report = await runHealthChecks({ a: ok, b: failing }, 100, fixedNow)
    expect(report.status).toBe('failing')
    expect(report.checks).toEqual({ a: 'ok', b: 'failing' })
    expect(JSON.stringify(report)).not.toContain('abc123')
    expect(JSON.stringify(report)).not.toContain('example.test')
    const logged = vi.mocked(console.error).mock.calls.flat().join(' ')
    expect(logged).not.toContain('abc123')
    expect(logged).not.toContain('example.test')
  })

  it('treats a missing setting as failing', async () => {
    const report = await runHealthChecks({ a: ok, b: async () => 'not_configured' }, 100, fixedNow)
    expect(report.status).toBe('failing')
    expect(report.checks.b).toBe('not_configured')
  })

  it('gives up on a dependency that does not answer, and tells it to stop', async () => {
    let aborted = false
    const hanging: HealthCheck = signal =>
      new Promise(() => {
        signal.addEventListener('abort', () => {
          aborted = true
        })
      })
    const report = await runHealthChecks({ slow: hanging, a: ok }, 20, fixedNow)
    expect(report.checks).toEqual({ slow: 'failing', a: 'ok' })
    expect(aborted).toBe(true)
  })
})

describe('getHealthReport', () => {
  it('reuses a report for a minute and shares one run between callers', async () => {
    let runs = 0
    const counted = {
      a: async () => {
        runs++
        return 'ok' as const
      },
    }
    let time = 1_000_000
    const now = () => time

    const [first, second] = await Promise.all([getHealthReport(counted, now), getHealthReport(counted, now)])
    expect(first).toBe(second)
    expect(runs).toBe(1)

    time += 59_000
    await getHealthReport(counted, now)
    expect(runs).toBe(1)

    time += 2_000
    await getHealthReport(counted, now)
    expect(runs).toBe(2)
  })
})

describe('dependency checks', () => {
  const signal = new AbortController().signal

  it('covers every external service the site relies on', () => {
    expect(Object.keys(DEPENDENCY_CHECKS).sort()).toEqual(['content', 'ethereum', 'marketplace', 'mintService', 'orders', 'wallet'])
  })

  it('reports missing settings without making a request', async () => {
    vi.stubEnv('AIRTABLE_BASE_ID', '')
    vi.stubEnv('AIRTABLE_API_KEY', '')
    vi.stubEnv('CONTENTFUL_SPACE_ID', '')
    vi.stubEnv('CONTENTFUL_ACCESS_TOKEN', '')
    vi.stubEnv('OPENSEA_API_KEY', '')
    vi.stubEnv('NEXT_PUBLIC_THIRDWEB_CLIENT_ID', '')
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    expect(await DEPENDENCY_CHECKS.wallet(signal)).toBe('not_configured')
    vi.stubEnv('NEXT_PUBLIC_THIRDWEB_CLIENT_ID', 'some-client-id')
    expect(await DEPENDENCY_CHECKS.wallet(signal)).toBe('ok')
    expect(await DEPENDENCY_CHECKS.orders(signal)).toBe('not_configured')
    expect(await DEPENDENCY_CHECKS.content(signal)).toBe('not_configured')
    expect(await DEPENDENCY_CHECKS.marketplace(signal)).toBe('not_configured')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('checks the orders table and the marketplace with one read each', async () => {
    vi.stubEnv('AIRTABLE_BASE_ID', 'appBase')
    vi.stubEnv('AIRTABLE_API_KEY', 'airtable-token')
    vi.stubEnv('OPENSEA_API_KEY', 'opensea-key')
    const urls: string[] = []
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      urls.push(String(input))
      return new Response('{}', { status: 200 })
    })

    expect(await DEPENDENCY_CHECKS.orders(signal)).toBe('ok')
    expect(await DEPENDENCY_CHECKS.marketplace(signal)).toBe('ok')
    expect(urls).toEqual([
      'https://api.airtable.com/v0/appBase/Orders?maxRecords=1&pageSize=1',
      'https://api.opensea.io/api/v2/collections/cryptokaiju',
    ])
  })

  it('fails when a service refuses the request', async () => {
    vi.stubEnv('AIRTABLE_BASE_ID', 'appBase')
    vi.stubEnv('AIRTABLE_API_KEY', 'airtable-token')
    vi.stubEnv('OPENSEA_API_KEY', 'opensea-key')
    vi.stubGlobal('fetch', async () => new Response('{"error":"expired"}', { status: 401 }))

    const report = await runHealthChecks(
      { orders: DEPENDENCY_CHECKS.orders, marketplace: DEPENDENCY_CHECKS.marketplace },
      1000,
      fixedNow
    )
    expect(report).toMatchObject({ status: 'failing', checks: { orders: 'failing', marketplace: 'failing' } })
  })

  it('needs the mint service to say it is ok, not just to answer', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"status":"degraded"}', { status: 200 }))
    await expect(DEPENDENCY_CHECKS.mintService(signal)).rejects.toThrow()

    vi.stubGlobal('fetch', async () => new Response('{"status":"ok"}', { status: 200 }))
    expect(await DEPENDENCY_CHECKS.mintService(signal)).toBe('ok')

    vi.stubGlobal('fetch', async () => new Response('Not found', { status: 404 }))
    await expect(DEPENDENCY_CHECKS.mintService(signal)).rejects.toMatchObject({ status: 404 })
  })

  it('needs a block number from Ethereum', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"jsonrpc":"2.0","id":1,"result":"0x10"}', { status: 200 }))
    expect(await DEPENDENCY_CHECKS.ethereum(signal)).toBe('ok')

    vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }))
    await expect(DEPENDENCY_CHECKS.ethereum(signal)).rejects.toThrow()
  })
})
