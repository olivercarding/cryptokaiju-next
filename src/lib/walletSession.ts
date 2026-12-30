// src/lib/walletSession.ts
// Whether this browser has a wallet connection to restore. Read only: the
// keys belong to thirdweb, which writes them when a wallet connects and
// removes them on disconnect.

const ACTIVE_WALLET_KEY = 'thirdweb:active-wallet-id'
const CONNECTED_WALLETS_KEY = 'thirdweb:connected-wallet-ids'

export function hasStoredWalletConnection(storage: { getItem(key: string): string | null } | null): boolean {
  if (!storage) return false
  try {
    if (storage.getItem(ACTIVE_WALLET_KEY)) return true
    const connected: unknown = JSON.parse(storage.getItem(CONNECTED_WALLETS_KEY) || '[]')
    return Array.isArray(connected) && connected.length > 0
  } catch {
    return false
  }
}

/** Pages that are about the visitor's wallet: the wallet interface loads with them. */
export function isWalletPage(pathname: string | null): boolean {
  return /^\/(my-kaiju|success)(\/|$)/.test(pathname ?? '')
}
