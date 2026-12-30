// src/lib/hooks/useEthPrice.ts
'use client'

import { useCallback, useEffect, useState } from 'react'

export const ETH_PRICE_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd'

export type EthPrice = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; usd: number }

/** The price of one ETH in US dollars, as a number, or null when the answer is not usable. */
export function parseEthPrice(body: unknown): number | null {
  const usd = (body as { ethereum?: { usd?: unknown } } | null)?.ethereum?.usd
  return typeof usd === 'number' && Number.isFinite(usd) && usd > 0 ? usd : null
}

/**
 * The price of ETH in US dollars, used to turn the shipping rate into ETH.
 * Nothing is fetched until `enabled`. A price that cannot be loaded stays
 * unknown: it is never guessed, and whatever needs it waits.
 */
export function useEthPrice(enabled = true): { price: EthPrice; reload: () => Promise<void> } {
  const [price, setPrice] = useState<EthPrice>({ status: 'idle' })

  const reload = useCallback(async () => {
    setPrice({ status: 'loading' })
    try {
      const response = await fetch(ETH_PRICE_URL, { signal: AbortSignal.timeout(10000) })
      const usd = response.ok ? parseEthPrice(await response.json()) : null
      if (usd === null) throw new Error('No price')
      setPrice({ status: 'ready', usd })
    } catch {
      setPrice({ status: 'failed' })
    }
  }, [])

  useEffect(() => {
    if (enabled) reload()
  }, [enabled, reload])

  return { price, reload }
}
