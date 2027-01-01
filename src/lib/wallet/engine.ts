// src/lib/wallet/engine.ts
// The wallet library: Reown AppKit for the connect window, email and social
// sign-in and the card top-up, with wagmi underneath for sending transactions.
// Nothing imports this file directly except ./store, which loads it on demand.
import { createAppKit } from '@reown/appkit'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import { mainnet } from '@reown/appkit/networks'
import { getAccount, sendTransaction, switchChain, waitForTransactionReceipt } from '@wagmi/core'
import { browserStorage } from '@/lib/shippingClaims'
import { REOWN_PROJECT_ID } from '@/lib/walletConfig'
import { hasStoredWalletConnection, rememberWalletConnection } from '@/lib/walletSession'
import { APP_METADATA, FEATURED_WALLET_IDS, SOCIAL_SIGN_INS } from '@/lib/wallets'
import { setWalletState } from './store'

/** One transaction for the connected wallet to send. */
export interface SendableTransaction {
  to: `0x${string}`
  value?: bigint
  data?: `0x${string}`
}

export class WalletNotReadyError extends Error {
  constructor() {
    super('No wallet account is connected')
    this.name = 'WalletNotReadyError'
  }
}

export interface WalletEngine {
  /** Opens the connect window, or the account window when a wallet is connected. */
  openConnect(): Promise<void>
  openAccount(): Promise<void>
  /** Opens the wallet service's "buy crypto with a card" window. */
  openTopUp(): Promise<void>
  /** Calls back each time the wallet service's window closes. Returns a function that stops it. */
  onWindowClosed(callback: () => void): () => void
  /** Sends one transaction on Ethereum mainnet. Resolves with its hash once the wallet has sent it. */
  send(transaction: SendableTransaction): Promise<{ transactionHash: `0x${string}` }>
  /** Waits for a transaction to be included in a block. */
  waitForReceipt(transactionHash: `0x${string}`): Promise<{ status: 'success' | 'reverted' }>
}

/** What the wallet service tells us about the account, reduced to what the site shows. */
export function walletStateFrom(
  account: { address?: string; isConnected?: boolean; status?: string } | undefined,
  settled: boolean,
  hadConnection: boolean,
) {
  if (account?.isConnected && account.address) {
    return { address: account.address as `0x${string}`, status: 'connected' as const }
  }
  // Until the library has finished starting up, "not connected" only means
  // "not yet": keep showing that an earlier connection is being restored.
  if (!settled && hadConnection) return { address: null, status: 'restoring' as const }
  if (account?.status === 'reconnecting') return { address: null, status: 'restoring' as const }
  return { address: null, status: 'disconnected' as const }
}

export async function startWallet(): Promise<WalletEngine> {
  const storage = browserStorage()
  const hadConnection = hasStoredWalletConnection(storage)
  if (hadConnection) setWalletState({ address: null, status: 'restoring' })

  const adapter = new WagmiAdapter({ projectId: REOWN_PROJECT_ID, networks: [mainnet] })
  const config = adapter.wagmiConfig

  const appKit = createAppKit({
    adapters: [adapter],
    projectId: REOWN_PROJECT_ID,
    networks: [mainnet],
    defaultNetwork: mainnet,
    enableNetworkSwitch: false,
    metadata: {
      name: APP_METADATA.name,
      description: APP_METADATA.description,
      // Wallet apps check this against the page that opened them, so previews
      // and local copies introduce themselves by their own address.
      url: typeof window === 'undefined' ? APP_METADATA.url : window.location.origin,
      icons: [APP_METADATA.logoUrl],
    },
    features: {
      email: true,
      socials: [...SOCIAL_SIGN_INS],
      emailShowWallets: true,
      connectMethodsOrder: ['email', 'social', 'wallet'],
      onramp: true,
      swaps: false,
      // The wallet service's own usage tracking. Off: the site's cookie
      // notice does not cover it.
      analytics: false,
    },
    featuredWalletIds: [...FEATURED_WALLET_IDS],
    // A wallet made by signing in is an ordinary account, the same kind a
    // wallet app holds: the mint list is checked against that address.
    defaultAccountTypes: { eip155: 'eoa' },
    themeMode: 'dark',
    themeVariables: { '--apkt-accent': '#ff6b9d', '--apkt-z-index': 10000 },
    termsConditionsUrl: `${APP_METADATA.url}/terms/`,
    privacyPolicyUrl: `${APP_METADATA.url}/privacy/`,
  })

  let settled = false
  const sync = () => {
    const next = walletStateFrom(appKit.getAccount('eip155'), settled, hadConnection)
    setWalletState(next)
    if (next.status === 'connected') rememberWalletConnection(storage, true)
    else if (next.status === 'disconnected' && settled) rememberWalletConnection(storage, false)
  }
  appKit.subscribeAccount(sync, 'eip155')
  try {
    await appKit.ready()
  } finally {
    settled = true
    sync()
  }

  return {
    openConnect: () => appKit.open({ view: 'Connect' }).then(() => undefined),
    openAccount: () => appKit.open({ view: 'Account' }).then(() => undefined),
    openTopUp: () => appKit.open({ view: 'OnRampProviders' }).then(() => undefined),
    onWindowClosed(callback) {
      let wasOpen = appKit.getState().open
      return appKit.subscribeState(({ open }) => {
        if (wasOpen && !open) callback()
        wasOpen = open
      })
    },
    async send(transaction) {
      const account = getAccount(config)
      if (!account.address) throw new WalletNotReadyError()
      // A wallet left on another network is asked to switch first.
      if (account.chainId !== mainnet.id) await switchChain(config, { chainId: mainnet.id })
      const transactionHash = await sendTransaction(config, { ...transaction, chainId: mainnet.id })
      return { transactionHash }
    },
    async waitForReceipt(transactionHash) {
      const receipt = await waitForTransactionReceipt(config, { hash: transactionHash, chainId: mainnet.id })
      return { status: receipt.status }
    },
  }
}
