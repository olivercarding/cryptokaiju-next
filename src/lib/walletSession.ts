// src/lib/walletSession.ts
// Whether this browser has a wallet connection to restore. The site keeps its
// own one-word note of this, so pages can ask without loading the wallet
// library: set when a wallet connects, cleared when it disconnects.

export const CONNECTED_KEY = 'kaiju:wallet-connected'

type ReadableStorage = { getItem(key: string): string | null }
type WritableStorage = ReadableStorage & { setItem(key: string, value: string): void }

export function hasStoredWalletConnection(storage: ReadableStorage | null): boolean {
  if (!storage) return false
  try {
    return storage.getItem(CONNECTED_KEY) === '1'
  } catch {
    return false
  }
}

/** Notes, or forgets, that a wallet is connected in this browser. Never throws. */
export function rememberWalletConnection(storage: WritableStorage | null, connected: boolean): void {
  if (!storage) return
  try {
    storage.setItem(CONNECTED_KEY, connected ? '1' : '0')
  } catch {
    // Storage is full or blocked: the only cost is a slower reconnect next visit.
  }
}

/** Pages that are about the visitor's wallet: the wallet interface loads with them. */
export function isWalletPage(pathname: string | null): boolean {
  return /^\/(my-kaiju|success)(\/|$)/.test(pathname ?? '')
}

/**
 * Opens the wallet connection window by pressing the header's connect button.
 * False when there is no such button to press.
 */
export function openWalletConnect(root: Pick<Document, 'querySelector'> | null = typeof document === 'undefined' ? null : document): boolean {
  const button = root?.querySelector<HTMLButtonElement>('[data-connect-wallet]')
  if (!button || button.disabled) return false
  button.click()
  return true
}
