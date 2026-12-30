// src/lib/wallets.ts
// The wallets the connect window offers, set out on purpose instead of left to
// the wallet library's defaults (which can change between its releases).
//
// First is the wallet for people who do not have one: they sign in with an
// email address, Google, Apple or a passkey and thirdweb creates and holds a
// wallet for that sign-in. Phone and Facebook are the other two sign-ins the
// library offered here by default before this list existed; they stay so that
// nobody who used one is locked out of the wallet it made.
//
// Then the browser and phone wallets the window has always shown, and
// WalletConnect for any other wallet app.
import { createWallet, inAppWallet, type Wallet } from 'thirdweb/wallets'

/** Sign-in methods for the built-in wallet, in the order they are shown. */
export const SIGN_IN_METHODS = ['email', 'google', 'apple', 'passkey', 'phone', 'facebook'] as const

/** Wallet apps listed after the built-in wallet. */
export const WALLET_APP_IDS = [
  'io.metamask',
  'com.coinbase.wallet',
  'me.rainbow',
  'io.rabby',
  'io.zerion.wallet',
  'com.okex.wallet',
  'walletConnect',
] as const

/** How the site introduces itself inside wallet apps and payment windows. */
export const APP_METADATA = {
  name: 'CryptoKaiju',
  description: 'Collectible NFTs Linked to Toys',
  url: 'https://cryptokaiju.io',
  // Shown inside wallet apps, so it has to be a full address.
  logoUrl: 'https://cryptokaiju.io/images/cryptokaiju-logo.png',
}

export const WALLETS: Wallet[] = [
  inAppWallet({ auth: { options: [...SIGN_IN_METHODS] } }),
  ...WALLET_APP_IDS.map(id => createWallet(id)),
]
