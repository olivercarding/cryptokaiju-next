// src/components/checkout/TopUpDialog.tsx
'use client'

// A window for adding ETH to the connected wallet by card. It says how much is
// needed, then hands over to the wallet service's own purchase window. The
// purchase is between the buyer and the payment provider they pick there; the
// ETH goes to the buyer's own wallet, and nothing is paid to CryptoKaiju at
// this step.
//
// The wallet service's window cannot be given the amount and does not say
// when a purchase has finished, so this window shows the amount to copy and
// reads the balance again each time that window closes.
import { useEffect, useId, useState } from 'react'
import { useDialog } from '@/lib/hooks/useDialog'
import { walletConfigured } from '@/lib/walletConfig'
import { loadWallet } from '@/lib/wallet/store'

export interface TopUpDialogProps {
  /** ETH needed, as a decimal string. The buyer enters it in the purchase window. */
  amountEth: string
  /** What the amount is for, e.g. "your mint, shipping and network fees". */
  covers: string
  onClose: () => void
  /** The purchase window closed: the balance can be read again. */
  onFunded: () => void
}

export default function TopUpDialog({ amountEth, covers, onClose, onFunded }: TopUpDialogProps) {
  const dialogRef = useDialog<HTMLDivElement>(true, onClose)
  const titleId = useId()
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)
  const [visited, setVisited] = useState(false)
  const [copied, setCopied] = useState(false)

  // Read the balance again whenever the purchase window closes.
  useEffect(() => {
    if (!walletConfigured) return
    let stop: (() => void) | undefined
    let cancelled = false
    loadWallet()
      .then(wallet => {
        if (cancelled) return
        stop = wallet.onWindowClosed(() => {
          setVisited(true)
          onFunded()
        })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      stop?.()
    }
  }, [onFunded])

  const openPurchase = async () => {
    setOpening(true)
    setFailed(false)
    try {
      const wallet = await loadWallet()
      await wallet.openTopUp()
    } catch (error) {
      console.error('The purchase window did not open:', error)
      setFailed(true)
    } finally {
      setOpening(false)
    }
  }

  const copyAmount = async () => {
    try {
      await navigator.clipboard.writeText(amountEth)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    // Above the cookie banner (z-100), which would otherwise sit over the
    // purchase button; below the wallet service's own windows (z-10000).
    <div className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto bg-black/75 p-4 sm:items-center">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-top-up-dialog
        className="w-full max-w-md rounded-2xl border border-white/20 bg-kaiju-navy p-5 text-white shadow-2xl outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-xl font-black">Add ETH to your wallet</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-white/30 px-3 py-1 text-sm font-semibold hover:bg-white/10"
          >
            Close
          </button>
        </div>

        <p className="mt-2 text-sm text-white/80">
          About <strong data-top-up-amount>{amountEth} ETH</strong> covers {covers}. You can buy it by card in the
          next step. The payment is handled by a payment provider you pick there; it may ask you to confirm who
          you are the first time. The ETH arrives in your own wallet, and nothing is paid to CryptoKaiju in
          this step.
        </p>

        <p className="mt-3 text-sm text-white/80">
          The provider opens in a new window. Choose ETH on the Ethereum network there, not another coin or
          network, and buy at least {amountEth} ETH.{' '}
          <button type="button" onClick={copyAmount} className="underline hover:text-white">
            {copied ? 'Amount copied' : 'Copy the amount'}
          </button>
        </p>

        {visited && (
          <p role="status" className="mt-3 rounded-lg border border-green-300/40 bg-green-300/10 p-3 text-sm text-green-100">
            If you bought ETH, it can take a few minutes to reach your wallet. Your balance is checked again when
            you close this window.
          </p>
        )}
        {failed && (
          <p role="alert" className="mt-3 rounded-lg border border-red-300/40 bg-red-300/10 p-3 text-sm text-red-100">
            The purchase window could not be opened. Check your connection and try again.
          </p>
        )}

        <div className="mt-4 flex justify-center">
          {walletConfigured ? (
            <button
              type="button"
              data-top-up-start
              onClick={openPurchase}
              aria-busy={opening || undefined}
              className="rounded-xl bg-kaiju-pink-deep px-6 py-3 text-base font-bold text-white hover:opacity-90"
            >
              {opening ? 'Opening…' : 'Buy ETH by card'}
            </button>
          ) : (
            <p role="status" className="text-sm text-white/80">Adding funds is unavailable right now.</p>
          )}
        </div>
      </div>
    </div>
  )
}
