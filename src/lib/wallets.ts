// src/lib/wallets.ts
// What the connect window offers, set out on purpose instead of left to the
// wallet library's defaults (which can change between its releases).
//
// First is the wallet for people who do not have one: they sign in with an
// email address, Google, Apple or Facebook and the wallet service (Reown
// AppKit) creates a wallet for that sign-in. Then the browser and phone
// wallets, and WalletConnect for any other wallet app.

/** Social sign-ins for the built-in wallet, in the order they are shown. Email is always offered first. */
export const SOCIAL_SIGN_INS = ['google', 'apple', 'facebook'] as const

/**
 * Wallets pinned to the top of the connect window, in this order: MetaMask,
 * Coinbase Wallet (now the Base app) and Rainbow. The IDs are the wallet
 * service's own, from its public wallet directory. Every other wallet is still
 * offered: installed browser wallets are detected, and the rest are in search.
 */
export const FEATURED_WALLET_IDS = [
  'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96',
  'fd20dc426fb37566d803205b19bbc1d4096b248ac04548e3cfb6b3a38bd033aa',
  '1ae92b26df02f0abca6304df07debccd18262fdf5fe82daa81593582dac9a369',
] as const

/** How the site introduces itself inside wallet apps and payment windows. */
export const APP_METADATA = {
  name: 'CryptoKaiju',
  description: 'Collectible NFTs Linked to Toys',
  url: 'https://cryptokaiju.io',
  // Shown inside wallet apps, so it has to be a full address.
  logoUrl: 'https://cryptokaiju.io/images/cryptokaiju-logo.png',
}
