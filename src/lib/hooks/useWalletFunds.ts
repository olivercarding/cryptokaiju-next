// src/lib/hooks/useWalletFunds.ts
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { readFunds, type WalletFunds } from '@/lib/chainRead'

export type FundsState =
  | { status: 'idle' | 'loading' | 'unknown' }
  | ({ status: 'ready' } & WalletFunds)

/**
 * The ETH a wallet holds and the current gas price. Read through the site's
 * own chain reader, so it does not depend on the wallet provider. When it
 * cannot be read the state is "unknown" and the page says nothing about the
 * balance: it never shows a guess.
 */
export function useWalletFunds(address: string | null, enabled = true): { funds: FundsState; refresh: () => Promise<void> } {
  const [funds, setFunds] = useState<FundsState>({ status: 'idle' })
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const request = ++latest.current
    if (!address || !enabled) {
      setFunds({ status: 'idle' })
      return
    }
    // Keep showing the last reading while a newer one loads.
    setFunds(previous => (previous.status === 'ready' ? previous : { status: 'loading' }))
    try {
      const answer = await readFunds(address)
      if (request === latest.current) setFunds({ status: 'ready', ...answer })
    } catch {
      if (request === latest.current) setFunds({ status: 'unknown' })
    }
  }, [address, enabled])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { funds, refresh }
}
