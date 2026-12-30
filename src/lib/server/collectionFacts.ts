// src/lib/server/collectionFacts.ts
// Figures about the collection for pages that are built on the server.
// Server only: do not import from client components.

import { unstable_cache } from 'next/cache'
import { KAIJU_NFT_ADDRESS, SELECTOR_TOTAL_SUPPLY, decodeUint } from '@/lib/kaijuAbi'
import { ethCallMany, isFrameworkSignal, type RpcFetch } from './ethRpc'

/** How long a page keeps a figure before it is read again, in seconds. */
export const FACTS_REVALIDATE_SECONDS = 3600

/** Reads totalSupply() from the token contract. Throws if it cannot be read. */
export async function readMintedCount(fetchImpl: RpcFetch = fetch): Promise<number> {
  const [hex] = await ethCallMany(KAIJU_NFT_ADDRESS, [SELECTOR_TOTAL_SUPPLY], fetchImpl, 'managed')
  const supply = hex ? decodeUint(hex) : null
  if (supply === null || supply <= BigInt(0) || supply > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('The number of Kaiju could not be read')
  }
  return Number(supply)
}

// Only a real answer is remembered: a failed read throws, so it is not saved.
const readMintedCountCached = unstable_cache(() => readMintedCount(), ['kaiju-minted-count-v1'], {
  revalidate: FACTS_REVALIDATE_SECONDS,
})

/**
 * How many Kaiju exist, from the blockchain. null when it could not be read:
 * pages then leave the figure out. They never fall back to a number written
 * in the code.
 */
export async function getMintedCount(): Promise<number | null> {
  try {
    return await readMintedCountCached()
  } catch (error) {
    if (isFrameworkSignal(error)) throw error
    return null
  }
}
