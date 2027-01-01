// src/components/shared/SharedConnectButton.tsx
'use client'

// The site's wallet button. It is an ordinary button: the wallet library is
// loaded when someone points at, focuses or presses it, and its window opens
// as soon as it is ready. Connected, it shows the wallet's address and opens
// the account window (balance, disconnect, add funds).
import { useState } from 'react'
import { walletConfigured } from '@/lib/walletConfig'
import { getWalletState, loadWallet, useWallet } from '@/lib/wallet/store'

interface SharedConnectButtonProps {
  className?: string
  label?: string
  variant?: 'header' | 'inline'
}

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`

export default function SharedConnectButton({ className, label, variant = 'inline' }: SharedConnectButtonProps) {
  const { address, status } = useWallet()
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)

  // Built without a wallet project ID: say so in place of the button. Pages
  // that only read the blockchain are not affected.
  if (!walletConfigured) {
    if (variant === 'header') return null
    return (
      <div className={className}>
        <p role="status" data-wallet-unavailable className="inline-block rounded-xl border border-current px-4 py-2 text-sm font-medium opacity-80">
          Wallet connection is unavailable right now
        </p>
      </div>
    )
  }

  const preload = () => {
    loadWallet().catch(() => undefined)
  }

  const press = async () => {
    setOpening(true)
    setFailed(false)
    try {
      const wallet = await loadWallet()
      if (getWalletState().status === 'connected') await wallet.openAccount()
      else await wallet.openConnect()
    } catch (error) {
      console.error('The wallet window did not open:', error)
      setFailed(true)
    } finally {
      setOpening(false)
    }
  }

  const text = address
    ? shortAddress(address)
    : status === 'restoring'
      ? 'Reconnecting…'
      : opening
        ? 'Connecting…'
        : (label ?? (variant === 'header' ? 'Connect' : 'Connect Wallet'))

  return (
    <div className={className}>
      <button
        type="button"
        data-connect-wallet
        data-wallet-state={status}
        className={variant === 'header' ? 'connect-button-standin' : 'min-w-[160px] cursor-pointer'}
        aria-busy={opening || status === 'restoring' || undefined}
        aria-label={address ? `Wallet ${shortAddress(address)}: open account` : undefined}
        onPointerEnter={preload}
        onFocus={preload}
        onTouchStart={preload}
        onClick={press}
      >
        {text}
      </button>
      {failed && (
        <p role="alert" className="mt-2 text-sm">
          The wallet window could not be opened. Check your connection and try again.
        </p>
      )}
    </div>
  )
}
