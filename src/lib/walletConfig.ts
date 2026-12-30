// src/lib/walletConfig.ts
// Whether the wallet service is set up. Kept apart from the wallet library so
// any page can ask without loading it.

/** The thirdweb client ID. Public by design: every browser that connects a wallet sends it. */
export const THIRDWEB_CLIENT_ID = (process.env.NEXT_PUBLIC_THIRDWEB_CLIENT_ID ?? '').trim()

/**
 * False when the site was built without a client ID. Pages still load and the
 * blockchain can still be read; connecting a wallet, minting and paying for
 * shipping are switched off.
 */
export const walletConfigured = THIRDWEB_CLIENT_ID.length > 0

export const WALLET_UNAVAILABLE_MESSAGE =
  'Wallet connection is unavailable right now, so minting and payments are paused. The rest of the site works as usual.'
