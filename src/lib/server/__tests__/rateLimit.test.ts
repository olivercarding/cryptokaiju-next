import { beforeEach, describe, expect, it } from 'vitest'
import { getClientKey, isRateLimited, resetRateLimits } from '@/lib/server/rateLimit'

describe('isRateLimited', () => {
  beforeEach(() => resetRateLimits())

  it('allows requests up to the limit, then blocks until the window ends', () => {
    const t0 = 1_000_000
    expect(isRateLimited('a', 2, 1000, t0)).toBe(false)
    expect(isRateLimited('a', 2, 1000, t0 + 1)).toBe(false)
    expect(isRateLimited('a', 2, 1000, t0 + 2)).toBe(true)
    expect(isRateLimited('a', 2, 1000, t0 + 1000)).toBe(false)
  })

  it('counts each key separately', () => {
    expect(isRateLimited('a', 1, 1000, 0)).toBe(false)
    expect(isRateLimited('b', 1, 1000, 0)).toBe(false)
    expect(isRateLimited('a', 1, 1000, 1)).toBe(true)
  })
})

describe('getClientKey', () => {
  it('uses the first forwarded address', () => {
    expect(getClientKey(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7')
  })

  it('falls back when no address is reported', () => {
    expect(getClientKey(new Headers())).toBe('unknown')
  })
})
