// src/lib/sendOnMainnet.ts
// Sends one transaction from the connected wallet on Ethereum mainnet, and
// waits for transactions to confirm. The wallet library is loaded here on
// demand, so the pages that call this do not carry it.
import { loadWallet } from '@/lib/wallet/store'
import type { SendableTransaction } from '@/lib/wallet/engine'

export type { SendableTransaction }

/** Resolves with the transaction hash once the wallet has sent it. Rejects if the wallet refuses or cannot send. */
export async function sendOnMainnet(transaction: SendableTransaction): Promise<{ transactionHash: `0x${string}` }> {
  const wallet = await loadWallet()
  return wallet.send(transaction)
}

/** Resolves once the transaction is in a block, with whether it succeeded. */
export async function waitForMainnetReceipt(transactionHash: `0x${string}`): Promise<{ status: 'success' | 'reverted' }> {
  const wallet = await loadWallet()
  return wallet.waitForReceipt(transactionHash)
}
