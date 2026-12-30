// src/lib/hooks/useMintPrice.ts
import { refreshChainStats, useChainStats } from '@/lib/chainStats'

/**
 * The price of one mystery box, read from the minting contract. While it is
 * unknown `priceInWei` is zero and `priceFormatted` says so: a made-up price
 * is never shown, because the contract accepts only the exact amount.
 */
export function useMintPrice() {
  const { mintPriceWei, loaded, failed } = useChainStats()
  const priceInWei = mintPriceWei ?? BigInt(0)
  // Wei to ETH for display (1 ETH = 1e18 wei).
  const priceInETH = (Number(priceInWei) / 1e18).toString()

  return {
    priceInETH,
    priceInWei,
    priceFormatted: priceInWei > BigInt(0) ? `${parseFloat(priceInETH).toFixed(3)} Ξ` : 'Unavailable',
    isLoading: !loaded,
    error: failed ? 'Failed to fetch mint price' : null,
    /** Reads the price again now. */
    retry: refreshChainStats,
  }
}
