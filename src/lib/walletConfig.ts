// src/lib/walletConfig.ts
// Whether the wallet service is set up. Kept apart from the wallet library so
// any page can ask without loading it.

/** The Reown project ID. Public by design: every browser that connects a wallet sends it. */
export const REOWN_PROJECT_ID = (process.env.NEXT_PUBLIC_REOWN_PROJECT_ID ?? '').trim()

/**
 * False when the site was built without a project ID. Pages still load and the
 * blockchain can still be read; connecting a wallet, minting and paying for
 * shipping are switched off.
 */
export const walletConfigured = REOWN_PROJECT_ID.length > 0

export const WALLET_UNAVAILABLE_MESSAGE =
  'Wallet connection is unavailable right now, so minting and payments are paused. The rest of the site works as usual.'
