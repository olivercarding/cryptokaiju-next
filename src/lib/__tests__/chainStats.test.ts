// The shared mint price and minted count shown on the home page.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createChainStatsStore } from '@/lib/chainStats'
import type { ChainStats } from '@/lib/chainRead'

afterEach(() => vi.useRealTimers())

function setup(answers: Array<ChainStats | Error>) {
  let reads = 0
  const read = async () => {
    const answer = answers[Math.min(reads++, answers.length - 1)]
    if (answer instanceof Error) throw answer
    return answer
  }
  return { store: createChainStatsStore(read), reads: () => reads }
}

const PRICE = BigInt('60000000000000000')

describe('chain stats store', () => {
  it('starts with no numbers and is not "loaded"', () => {
    const { store, reads } = setup([{ mintPriceWei: PRICE, totalSupply: 1713 }])
    expect(store.getState()).toEqual({ mintPriceWei: null, totalSupply: null, loaded: false, failed: false })
    expect(reads()).toBe(0)
  })

  it('reads once for any number of components, then every 30 seconds, and stops when none are left', async () => {
    vi.useFakeTimers()
    const { store, reads } = setup([{ mintPriceWei: PRICE, totalSupply: 1713 }])
    const changes = vi.fn()
    const first = store.subscribe(changes)
    const second = store.subscribe(() => {})
    await vi.advanceTimersByTimeAsync(0)
    expect(reads()).toBe(1)
    expect(store.getState()).toEqual({ mintPriceWei: PRICE, totalSupply: 1713, loaded: true, failed: false })
    expect(changes).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(30_000)
    expect(reads()).toBe(2)

    first()
    second()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(reads()).toBe(2)
  })

  it('shares one request between simultaneous refreshes', async () => {
    const { store, reads } = setup([{ mintPriceWei: PRICE, totalSupply: 1713 }])
    await Promise.all([store.refresh(), store.refresh(), store.refresh()])
    expect(reads()).toBe(1)
  })

  it('keeps the last numbers and says so when a later read fails, then recovers', async () => {
    const { store } = setup([{ mintPriceWei: PRICE, totalSupply: 1713 }, new Error('offline'), { mintPriceWei: PRICE, totalSupply: 1714 }])
    await store.refresh()
    await store.refresh()
    expect(store.getState()).toEqual({ mintPriceWei: PRICE, totalSupply: 1713, loaded: true, failed: true })
    await store.refresh()
    expect(store.getState()).toEqual({ mintPriceWei: PRICE, totalSupply: 1714, loaded: true, failed: false })
  })

  it('has no price at all when the first read fails: nothing is made up', async () => {
    const { store } = setup([new Error('offline')])
    await store.refresh()
    expect(store.getState()).toEqual({ mintPriceWei: null, totalSupply: null, loaded: true, failed: true })
  })

  it('keeps the last known value of a number the contract did not answer for', async () => {
    const { store } = setup([{ mintPriceWei: PRICE, totalSupply: 1713 }, { mintPriceWei: null, totalSupply: 1714 }])
    await store.refresh()
    await store.refresh()
    expect(store.getState()).toMatchObject({ mintPriceWei: PRICE, totalSupply: 1714 })
  })
})
