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

/** How the site introduces itself inside wallet apps and payment windows. */
export const APP_METADATA = {
  name: 'CryptoKaiju',
  description: 'Collectible NFTs Linked to Toys',
  url: 'https://cryptokaiju.io',
  // Shown inside wallet apps, so it has to be a full address.
  logoUrl: 'https://cryptokaiju.io/images/cryptokaiju-logo.png',
}
