// src/lib/hooks/useMintPrice.ts
import { useState, useEffect } from 'react'
import { getContract, readContract } from "thirdweb"
import { ethereum } from "thirdweb/chains"
import { thirdwebClient, MERKLE_MINTER_ADDRESS, MERKLE_MINTER_ABI } from '@/lib/thirdweb'

export function useMintPrice() {
  const [priceInETH, setPriceInETH] = useState<string>('0')
  const [priceInWei, setPriceInWei] = useState<bigint>(BigInt(0))
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchPrice = async () => {
      try {

        const contract = getContract({
          client: thirdwebClient,
          chain: ethereum,
          address: MERKLE_MINTER_ADDRESS,
          abi: MERKLE_MINTER_ABI,
        })

        // Fetch price from contract (returns price in wei)
        const priceWei = await readContract({
          contract,
          method: "pricePerNFTInETH",
          params: []
        })

        setPriceInWei(priceWei)
        
        // Convert wei to ETH for display (1 ETH = 1e18 wei)
        const priceETH = (Number(priceWei) / 1e18).toString()
        setPriceInETH(priceETH)
        setError(null)

      } catch (err) {
        console.error('Error fetching mint price:', err)
        // Keep the last price read from the contract, if there was one. Never
        // substitute a made-up price: the contract only accepts the exact amount.
        setError('Failed to fetch mint price')
      } finally {
        setIsLoading(false)
      }
    }

    fetchPrice()

    // Refresh price every 60 seconds (prices change less frequently than supply)
    const interval = setInterval(fetchPrice, 60000)
    return () => clearInterval(interval)
  }, [])

  return { 
    priceInETH, 
    priceInWei, 
    priceFormatted: priceInWei > BigInt(0) ? `${parseFloat(priceInETH).toFixed(3)} Ξ` : 'Unavailable',
    isLoading, 
    error 
  }
}