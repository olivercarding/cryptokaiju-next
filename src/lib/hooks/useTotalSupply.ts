// src/lib/hooks/useTotalSupply.ts
import { useChainStats } from '@/lib/chainStats'

/**
 * The number of Kaiju minted, read from the contract. `totalSupply` is null
 * until the first successful read and stays null if the chain cannot be
 * reached: callers show nothing rather than an estimate.
 */
export function useTotalSupply() {
  const { totalSupply, loaded, failed } = useChainStats()
  return { totalSupply, isLoading: !loaded, error: failed ? 'Failed to fetch minted count' : null }
}
