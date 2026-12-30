import { describe, expect, it } from 'vitest'
import { LookupCache, type CacheStorage } from '@/lib/lookupCache'

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  const writes: string[] = []
  const storage: CacheStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
      writes.push(value)
      data.set(key, value)
    },
    removeItem: key => void data.delete(key),
  }
  return { storage, data, writes }
}

/** A clock and a timer queue the test controls. */
function controls() {
  let now = 1_000_000
  const queue: Array<() => void> = []
  return {
    now: () => now,
    advance: (ms: number) => void (now += ms),
    schedule: (run: () => void) => void queue.push(run),
    flush: () => queue.splice(0).forEach(run => run()),
    pending: () => queue.length,
  }
}

describe('the lookup cache', () => {
  it('writes a burst of changes to storage once, not once per change', () => {
    const { storage, writes } = fakeStorage()
    const time = controls()
    const cache = new LookupCache({ storage, now: time.now, schedule: time.schedule })

    for (let index = 0; index < 250; index++) cache.set(`token:${index}`, { tokenId: String(index) }, 60_000)
    expect(writes).toHaveLength(0)
    expect(time.pending()).toBe(1)

    time.flush()
    expect(writes).toHaveLength(1)
    expect(Object.keys(JSON.parse(writes[0]))).toHaveLength(250)

    cache.set('token:250', { tokenId: '250' }, 60_000)
    time.flush()
    expect(writes).toHaveLength(2)
  })

  it('gives back after a reload exactly what was stored', () => {
    const { storage } = fakeStorage()
    const time = controls()
    const first = new LookupCache({ storage, now: time.now, schedule: time.schedule })
    const token = { tokenId: '1600', nfcId: '045717BA4E6E80', owner: '0xabc', tokenURI: 'ipfs://x', birthDate: 1555000000 }
    first.set('token:1600', token, 60_000)
    time.flush()

    const reloaded = new LookupCache({ storage, now: time.now, schedule: time.schedule })
    expect(reloaded.get('token:1600')).toEqual(token)
    expect(typeof reloaded.get<typeof token>('token:1600')?.birthDate).toBe('number')
  })

  it('forgets entries when their time is up, in memory and after a reload', () => {
    const { storage } = fakeStorage()
    const time = controls()
    const cache = new LookupCache({ storage, now: time.now, schedule: time.schedule })
    cache.set('short', 1, 1_000)
    cache.set('long', 2, 60_000)
    time.flush()

    time.advance(1_000)
    expect(cache.get('short')).toBeNull()
    expect(cache.get('long')).toBe(2)
    const reloaded = new LookupCache({ storage, now: time.now, schedule: time.schedule })
    expect(reloaded.get('short')).toBeNull()
    expect(reloaded.size).toBe(1)
  })

  it('drops the least recently used entry when full', () => {
    const cache = new LookupCache({ maxEntries: 3 })
    cache.set('a', 1, 60_000)
    cache.set('b', 2, 60_000)
    cache.set('c', 3, 60_000)
    expect(cache.get('a')).toBe(1) // now the most recently used
    cache.set('d', 4, 60_000)
    expect(cache.get('b')).toBeNull()
    expect(cache.get('a')).toBe(1)
    expect(cache.size).toBe(3)
  })

  it('carries on when storage is unreadable, full or switched off', () => {
    for (const stored of ['not json', '[1,2]', 'null', '{"a":5}', '{"a":{"data":1}}', '{"a":{"data":1,"expires":"soon"}}']) {
      const cache = new LookupCache({ storage: fakeStorage({ kaiju_lookup_cache: stored }).storage })
      expect(cache.size, stored).toBe(0)
    }

    const time = controls()
    const broken: CacheStorage = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota exceeded')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    }
    const cache = new LookupCache({ storage: broken, now: time.now, schedule: time.schedule })
    cache.set('a', 1, 60_000)
    expect(() => time.flush()).not.toThrow()
    expect(cache.get('a')).toBe(1)
    expect(() => cache.clear()).not.toThrow()
    expect(cache.size).toBe(0)

    const memoryOnly = new LookupCache()
    memoryOnly.set('a', 1, 60_000)
    expect(memoryOnly.get('a')).toBe(1)
  })
})
