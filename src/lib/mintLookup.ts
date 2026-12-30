// src/lib/mintLookup.ts
// Works out which Kaiju a transaction minted, from its receipt. Used to find a
// mint on a device that has no local record of it. Pure functions; the caller
// supplies the receipt.

export const KAIJU_NFT_ADDRESS = '0x102c527714ab7e652630cac7a30abb482b041fd0'

// keccak256("Transfer(address,address,uint256)")
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const ZERO_TOPIC = '0x' + '0'.repeat(64)

export interface ReceiptLike {
  status: 'success' | 'reverted' | string
  logs: ReadonlyArray<{ address: string; topics: ReadonlyArray<string> }>
}

export type MintLookupResult =
  | { ok: true; tokenIds: bigint[] }
  | { ok: false; reason: 'reverted' | 'not_a_mint' | 'other_wallet' }

const addressTopic = (address: string) => '0x' + address.toLowerCase().replace(/^0x/, '').padStart(64, '0')

/**
 * Token IDs this transaction minted to `wallet`. Goes by the Kaiju contract's
 * own mint events, not by who sent the transaction: a mint paid for by card is
 * sent by a payment relayer, not by the collector's wallet.
 */
export function findMintedTokenIds(receipt: ReceiptLike, wallet: string): MintLookupResult {
  if (receipt.status !== 'success') return { ok: false, reason: 'reverted' }

  const walletTopic = addressTopic(wallet)
  const tokenIds: bigint[] = []
  let mintedToOthers = false
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== KAIJU_NFT_ADDRESS) continue
    if (log.topics.length !== 4 || log.topics[0].toLowerCase() !== TRANSFER_TOPIC) continue
    if (log.topics[1].toLowerCase() !== ZERO_TOPIC) continue
    if (log.topics[2].toLowerCase() === walletTopic) tokenIds.push(BigInt(log.topics[3]))
    else mintedToOthers = true
  }

  if (tokenIds.length > 0) return { ok: true, tokenIds }
  return { ok: false, reason: mintedToOthers ? 'other_wallet' : 'not_a_mint' }
}

export const MINT_LOOKUP_MESSAGES: Record<Exclude<MintLookupResult, { ok: true }>['reason'], string> = {
  reverted: 'That transaction failed on-chain, so nothing was minted.',
  not_a_mint: 'That transaction did not mint any CryptoKaiju.',
  other_wallet: 'That mint went to a different wallet. Connect the wallet that received the Kaiju.',
}

/** Extracts the IPFS path from a token URI in any of the forms the contract returns. */
export function tokenUriToIpfsPath(tokenUri: string): string {
  if (tokenUri.includes('/ipfs/')) return tokenUri.split('/ipfs/')[1].split('?')[0]
  return tokenUri.replace(/^ipfs:\/\//, '')
}
