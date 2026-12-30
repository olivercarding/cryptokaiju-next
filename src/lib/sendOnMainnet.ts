// src/lib/sendOnMainnet.ts
// Sends one transaction from the connected wallet on Ethereum mainnet.
//
// The wallet library's own "send" hook brings its whole payment window with
// it, which is several hundred kilobytes on every page that uses the hook.
// This sends the transaction directly; adding funds is offered separately, in
// a window that loads only when someone opens it (see TopUpDialog).
import { sendTransaction } from 'thirdweb'
import { ethereum } from 'thirdweb/chains'
import type { Wallet } from 'thirdweb/wallets'

/** Any prepared transaction, whatever contract it was built from. */
export type SendableTransaction = Parameters<typeof sendTransaction>[0]['transaction']

export class WalletNotReadyError extends Error {
  constructor() {
    super('No wallet account is connected')
    this.name = 'WalletNotReadyError'
  }
}

/** Resolves with the transaction hash once the wallet has sent it. Rejects if the wallet refuses or cannot send. */
export async function sendOnMainnet(
  wallet: Wallet | undefined,
  transaction: SendableTransaction,
): Promise<{ transactionHash: `0x${string}` }> {
  if (!wallet) throw new WalletNotReadyError()
  // A wallet left on another network is asked to switch first.
  if (wallet.getChain()?.id !== ethereum.id) await wallet.switchChain(ethereum)
  const account = wallet.getAccount()
  if (!account) throw new WalletNotReadyError()
  const { transactionHash } = await sendTransaction({ account, transaction })
  return { transactionHash }
}
