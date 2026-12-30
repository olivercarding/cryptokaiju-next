// src/lib/hooks/useTotalSupply.ts
import { useState, useEffect } from 'react'
import { getContract, readContract } from "thirdweb"
import { ethereum } from "thirdweb/chains"
import { thirdwebClient, KAIJU_NFT_ADDRESS, ERC721_ABI } from '@/lib/thirdweb'

/**
 * The number of Kaiju minted, read from the contract. `totalSupply` is null
 * until the first successful read and stays null if the chain cannot be
 * reached: callers show nothing rather than an estimate.
 */
export function useTotalSupply() {
  const [totalSupply, setTotalSupply] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const fetchTotalSupply = async () => {
      try {
        const contract = getContract({
          client: thirdwebClient,
          chain: ethereum,
          address: KAIJU_NFT_ADDRESS,
          abi: ERC721_ABI,
        })

        const supply = await readContract({
          contract,
          method: "totalSupply",
          params: []
        })

        if (cancelled) return
        setTotalSupply(Number(supply))
        setError(null)
      } catch (err) {
        if (cancelled) return
        console.error('Error fetching total supply:', err)
        // Keep the last count read from the contract, if there was one.
        setError('Failed to fetch minted count')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    fetchTotalSupply()

    // Refresh every 30 seconds
    const interval = setInterval(fetchTotalSupply, 30000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  return { totalSupply, isLoading, error }
}
