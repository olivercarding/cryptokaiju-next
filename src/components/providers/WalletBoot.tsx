// src/components/providers/WalletBoot.tsx
'use client'

// Decides when the wallet library is loaded without being asked for:
//   - on the pages about the visitor's wallet,
//   - when this browser has a wallet connection to restore.
// Everywhere else it waits until someone points at or presses a connect button.
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { browserStorage } from '@/lib/shippingClaims'
import { walletConfigured } from '@/lib/walletConfig'
import { hasStoredWalletConnection, isWalletPage } from '@/lib/walletSession'
import { getWalletState, loadWallet, setWalletState } from '@/lib/wallet/store'

export default function WalletBoot() {
  const pathname = usePathname()

  useEffect(() => {
    if (!walletConfigured) return
    const restoring = hasStoredWalletConnection(browserStorage())
    if (!restoring && !isWalletPage(pathname)) return
    // Say so straight away, so pages show "reconnecting" and not "connect".
    if (restoring && getWalletState().status === 'idle') setWalletState({ address: null, status: 'restoring' })
    loadWallet().catch(error => console.error('The wallet library did not load:', error))
  }, [pathname])

  return null
}
