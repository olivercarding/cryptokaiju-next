// src/lib/chainStats.ts
// The mint price and the minted count, kept in one place for every component
// that shows them. One request refreshes both, every 30 seconds, and only
// while something on the page is showing them and the tab is visible.

import { useSyncExternalStore } from 'react'
import { readStats, type ChainStats } from '@/lib/chainRead'

export interface ChainStatsState extends ChainStats {
  /** True once the first read has finished, whether or not it worked. */
  loaded: boolean
  /** True when the latest read failed. Numbers from an earlier read are kept. */
  failed: boolean
}

const REFRESH_MS = 30_000
const INITIAL: ChainStatsState = { mintPriceWei: null, totalSupply: null, loaded: false, failed: false }

export interface ChainStatsStore {
  subscribe: (listener: () => void) => () => void
  getState: () => ChainStatsState
  /** Reads again now. Simultaneous callers share one request. */
  refresh: () => Promise<void>
}

/** A store around `read`. Exported for tests; the site uses the one below. */
export function createChainStatsStore(read: () => Promise<ChainStats> = readStats): ChainStatsStore {
  let state = INITIAL
  let inFlight: Promise<void> | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  let lastRun = 0
  const listeners = new Set<() => void>()

  const refresh = () => {
    inFlight ??= read()
      .then(
        stats => {
          // A number the contract did not answer for keeps its last known value.
          state = {
            mintPriceWei: stats.mintPriceWei ?? state.mintPriceWei,
            totalSupply: stats.totalSupply ?? state.totalSupply,
            loaded: true,
            failed: false,
          }
        },
        () => {
          // Never a made-up number: keep what was last read and say the read failed.
          state = { ...state, loaded: true, failed: true }
        }
      )
      .finally(() => {
        inFlight = null
        lastRun = Date.now()
        listeners.forEach(listener => listener())
      })
    return inFlight
  }

  const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  const onVisible = () => {
    if (!hidden() && Date.now() - lastRun >= REFRESH_MS) void refresh()
  }

  return {
    getState: () => state,
    refresh,
    subscribe(listener) {
      listeners.add(listener)
      if (listeners.size === 1) {
        void refresh()
        timer = setInterval(() => {
          if (!hidden()) void refresh()
        }, REFRESH_MS)
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible)
      }
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          if (timer) clearInterval(timer)
          timer = null
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible)
        }
      }
    },
  }
}

const store = createChainStatsStore()

export const refreshChainStats = () => store.refresh()

export function useChainStats(): ChainStatsState {
  return useSyncExternalStore(store.subscribe, store.getState, () => INITIAL)
}
