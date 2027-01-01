// src/lib/wallet/store.ts
'use client'

// The connected wallet, as the pages see it. This file is small and has no
// wallet library in it, so every page can read the wallet's state cheaply.
// The wallet library itself (Reown AppKit, see ./engine) is by far the largest
// piece of JavaScript on the site, and most visitors never open it: it is
// loaded the first time something needs it, and reports back into this store.
import { useSyncExternalStore } from 'react'
import { walletConfigured } from '@/lib/walletConfig'
import type { WalletEngine } from './engine'

export type WalletStatus =
  /** The wallet library is not loaded and there is no connection to restore. */
  | 'idle'
  /** A connection from an earlier visit is being restored. */
  | 'restoring'
  | 'connected'
  | 'disconnected'

export interface WalletState {
  address: `0x${string}` | null
  status: WalletStatus
}

const NOT_LOADED: WalletState = { address: null, status: 'idle' }
let state: WalletState = NOT_LOADED
const listeners = new Set<() => void>()

export const getWalletState = (): WalletState => state

export function setWalletState(next: WalletState): void {
  if (next.address === state.address && next.status === state.status) return
  state = next
  listeners.forEach(listener => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The connected wallet. Re-renders the component when it changes. */
export function useWallet(): WalletState {
  return useSyncExternalStore(subscribe, getWalletState, () => NOT_LOADED)
}

export class WalletUnavailableError extends Error {
  constructor() {
    super('The wallet service is not set up')
    this.name = 'WalletUnavailableError'
  }
}

let loading: Promise<WalletEngine> | null = null

/**
 * Loads the wallet library once and resolves when it has finished restoring
 * any earlier connection. Safe to call from anywhere, any number of times.
 * A failed load can be retried by calling again.
 */
export function loadWallet(): Promise<WalletEngine> {
  if (!walletConfigured) return Promise.reject(new WalletUnavailableError())
  loading ??= import('./engine')
    .then(engine => engine.startWallet())
    .catch(error => {
      loading = null
      // Whatever was being restored is not coming back on this attempt.
      if (state.status === 'restoring') setWalletState({ address: null, status: 'disconnected' })
      throw error
    })
  return loading
}

/** For tests: forget the loaded library and the state. */
export function resetWalletForTests(): void {
  loading = null
  state = NOT_LOADED
  listeners.clear()
}
