// The IPFS proxy asks its gateways side by side once the first one is slow,
// so a file the first gateway does not have no longer takes twenty seconds.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GATEWAYS, HEAD_START_MS, fetchFromGateways, type Gateway } from '@/lib/server/ipfsGateways'

const OWN: Gateway = { url: 'https://own.example/ipfs', timeoutMs: 6000 }
const PUBLIC_A: Gateway = { url: 'https://a.example/ipfs', timeoutMs: 8000 }
const PUBLIC_B: Gateway = { url: 'https://b.example/ipfs', timeoutMs: 8000 }
const ALL = [OWN, PUBLIC_A, PUBLIC_B]

type Answer = { afterMs: number; status?: number; body?: unknown; type?: string } | 'never'
let answers: Record<string, Answer>
let asked: string[]
let aborted: string[]

const json = (body: unknown) => ({ body, type: 'application/json' })

beforeEach(() => {
  vi.useFakeTimers()
  answers = {}
  asked = []
  aborted = []
  vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) => {
    const url = String(input)
    const host = new URL(url).host
    asked.push(host)
    const answer = answers[host] ?? 'never'
    return new Promise<Response>((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        aborted.push(host)
        reject(new DOMException('aborted', 'AbortError'))
      })
      if (answer === 'never') return
      setTimeout(() => {
        const text = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body ?? {})
        resolve(new Response(text, { status: answer.status ?? 200, headers: { 'content-type': answer.type ?? 'application/json' } }))
      }, answer.afterMs)
    })
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function run(gateways = ALL) {
  let result: Awaited<ReturnType<typeof fetchFromGateways>> | undefined
  let doneAt = -1
  const started = Date.now()
  fetchFromGateways('QmFile', gateways, 1200).then(value => {
    result = value
    doneAt = Date.now() - started
  })
  await vi.advanceTimersByTimeAsync(30_000)
  return { result, doneAt }
}

describe('fetchFromGateways', () => {
  it('asks only the project gateway when it answers quickly', async () => {
    answers['own.example'] = { afterMs: 300, ...json({ name: 'Uri' }) }
    const { result, doneAt } = await run()
    expect(result).toMatchObject({ contentType: 'application/json' })
    expect(asked).toEqual(['own.example'])
    expect(doneAt).toBe(300)
  })

  it('asks the public gateways as well once the project gateway has been slow, and takes the first answer', async () => {
    answers['own.example'] = { afterMs: 10_500, status: 404 } // how long its "not found" takes
    answers['a.example'] = { afterMs: 5_000, ...json({ name: 'Uri' }) }
    answers['b.example'] = { afterMs: 700, status: 403 }
    const { result, doneAt } = await run()
    expect(result).toMatchObject({ contentType: 'application/json' })
    expect(asked).toEqual(['own.example', 'a.example', 'b.example'])
    expect(doneAt).toBe(1200 + 5_000)
    // The request still running is dropped once there is an answer.
    expect(aborted).toContain('own.example')
  })

  it('moves on at once when the project gateway refuses', async () => {
    answers['own.example'] = { afterMs: 100, status: 500 }
    answers['a.example'] = { afterMs: 400, ...json({ name: 'Uri' }) }
    const { result, doneAt } = await run()
    expect(result).not.toBeNull()
    expect(doneAt).toBe(500)
  })

  it('gives up in under ten seconds when no gateway has the file', async () => {
    answers['own.example'] = { afterMs: 10_500, status: 404 }
    const { result, doneAt } = await run()
    expect(result).toBeNull()
    // The slowest wait is the public gateways' eight seconds after the head start.
    expect(doneAt).toBe(1200 + 8000)
    expect(doneAt).toBeLessThan(10_000)
  })

  it('refuses a file that is neither an image nor JSON, even if another gateway is down', async () => {
    answers['own.example'] = { afterMs: 100, body: '<html>hello</html>', type: 'text/html' }
    const { result } = await run([OWN])
    expect(result).toBe('unsupported')

    answers['a.example'] = { afterMs: 200, status: 502 }
    expect((await run([OWN, PUBLIC_A])).result).toBe('unsupported')
  })

  it('returns an image with its own content type', async () => {
    answers['own.example'] = { afterMs: 50, body: 'PNGDATA', type: 'image/png; charset=binary' }
    const { result } = await run([OWN])
    expect(result).toMatchObject({ contentType: 'image/png' })
  })

  it('has nothing to return when there are no gateways', async () => {
    expect((await run([])).result).toBeNull()
  })

  it('is set up with the project gateway first and a short head start', () => {
    expect(GATEWAYS[0].url).toBe('https://cryptokaiju.mypinata.cloud/ipfs')
    expect(GATEWAYS.length).toBeGreaterThanOrEqual(2)
    expect(HEAD_START_MS).toBeLessThanOrEqual(2000)
    const slowest = HEAD_START_MS + Math.max(...GATEWAYS.slice(1).map(gateway => gateway.timeoutMs))
    // Inside the browser's own wait for the proxy, and the route's time limit.
    expect(slowest).toBeLessThan(11_000)
  })
})
