import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createOrdersCheck,
  DEPENDENCY_CHECKS,
  getHealthReport,
  resetHealthReport,
  runHealthChecks,
  type HealthCheck,
  type OrdersProbe,
  type SharedAnswer,
} from '@/lib/server/health'

// The framework's shared cache only exists inside a running server. Here it
// is a map that lasts for one test.
const frameworkCache = vi.hoisted(() => new Map<string, unknown>())
vi.mock('next/cache', () => ({
  unstable_cache:
    <T,>(read: () => Promise<T>, key: string[]) =>
    async () => {
      const id = key.join('|')
      if (!frameworkCache.has(id)) frameworkCache.set(id, await read())
      return frameworkCache.get(id) as T
    },
}))

const ok: HealthCheck = async () => 'ok'
const fixedNow = () => new Date('2027-01-01T00:00:00Z')

beforeEach(() => {
  resetHealthReport()
  frameworkCache.clear()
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

describe('orders table check', () => {
  const signal = new AbortController().signal
  const HOUR = 60 * 60_000
  const MINUTE = 60_000

  /** A shared cache like the framework's, a clock, and a table that can be made to fail. */
  function setup() {
    const answers = new Map<string, OrdersProbe>()
    const shared: SharedAnswer = async (key, read) => {
      const id = key.join('|')
      if (!answers.has(id)) answers.set(id, await read())
      return answers.get(id) as OrdersProbe
    }
    const world = { now: 0, working: true, reads: 0 }
    const read = async (): Promise<OrdersProbe> => {
      world.reads++
      return world.working ? { ok: true, status: null } : { ok: false, status: 403 }
    }
    // Two checks sharing one cache stand in for two server instances.
    const first = createOrdersCheck(shared, () => world.now, read)
    const second = createOrdersCheck(shared, () => world.now, read)
    return { world, first, second }
  }

  beforeEach(() => {
    vi.stubEnv('AIRTABLE_BASE_ID', 'appBase')
    vi.stubEnv('AIRTABLE_API_KEY', 'airtable-token')
  })

  it('reads a healthy table once in six hours, however often and wherever it is asked', async () => {
    const { world, first, second } = setup()
    for (let minute = 0; minute < 6 * 60; minute++) {
      world.now = minute * MINUTE
      expect(await first(signal)).toBe('ok')
      expect(await second(signal)).toBe('ok')
    }
    expect(world.reads).toBe(1)
    world.now = 6 * HOUR
    await first(signal)
    expect(world.reads).toBe(2)
  })

  it('stays under 150 reads in a 30-day month of minute-by-minute polling', async () => {
    const { world, first } = setup()
    for (let minute = 0; minute < 30 * 24 * 60; minute += 1) {
      world.now = minute * MINUTE
      await first(signal)
    }
    expect(world.reads).toBe(120)
  })

  it('while the table is failing, looks again once a quarter of an hour, not once a minute', async () => {
    const { world, first, second } = setup()
    world.working = false
    for (let minute = 0; minute < 60; minute++) {
      world.now = minute * MINUTE
      await expect(first(signal)).rejects.toMatchObject({ status: 403 })
      await expect(second(signal)).rejects.toMatchObject({ status: 403 })
    }
    // One read for the six-hour window, then one per quarter hour.
    expect(world.reads).toBe(5)
  })

  it('shows a fix within a quarter of an hour', async () => {
    const { world, first } = setup()
    world.working = false
    await expect(first(signal)).rejects.toBeTruthy()
    world.working = true
    world.now = 14 * MINUTE
    await expect(first(signal)).rejects.toBeTruthy()
    world.now = 15 * MINUTE
    expect(await first(signal)).toBe('ok')
  })

  it('makes no read when the table is not set up', async () => {
    const { world, first } = setup()
    vi.stubEnv('AIRTABLE_API_KEY', '')
    expect(await first(signal)).toBe('not_configured')
    expect(world.reads).toBe(0)
  })

  it('does not put the error text in what it throws', async () => {
    const { world, first } = setup()
    world.working = false
    const error = await first(signal).then(() => null, e => e as Error)
    expect(error).not.toBeNull()
    expect(error?.message).not.toMatch(/airtable|token|appBase/i)
  })
})
