// src/components/checkout/TopUpDialog.tsx
'use client'

// A window for adding ETH to the connected wallet, by card or with crypto held
// elsewhere, using the wallet service's purchase component. It is loaded only
// when someone opens it. The purchase is between the buyer and the payment
// provider they pick inside the window; the ETH goes to the buyer's own
// wallet, and nothing is paid to CryptoKaiju at this step.
import { useId, useState } from 'react'
import { BuyWidget } from 'thirdweb/react'
import { ethereum } from 'thirdweb/chains'
import { useDialog } from '@/lib/hooks/useDialog'
import { thirdwebClient } from '@/lib/thirdweb'
import { APP_METADATA, WALLETS } from '@/lib/wallets'

export interface TopUpDialogProps {
  /** ETH to offer, as a decimal string. The buyer can change it in the window. */
  amountEth: string
  /** What the amount is for, e.g. "your mint, shipping and network fees". */
  covers: string
  onClose: () => void
  /** The purchase finished: the balance can be read again. */
  onFunded: () => void
}

export default function TopUpDialog({ amountEth, covers, onClose, onFunded }: TopUpDialogProps) {
  const dialogRef = useDialog<HTMLDivElement>(true, onClose)
  const titleId = useId()
  const [done, setDone] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    // Above the cookie banner (z-100), which would otherwise sit over the
    // purchase button; below the wallet library's own windows (z-10000).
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
          About {amountEth} ETH covers {covers}. Pay by card, or with crypto you hold in another wallet or on
          another network. A card payment is handled by a payment provider you pick in the next step; it may ask
          you to confirm who you are the first time. The ETH arrives in your own wallet, and nothing is paid to
          CryptoKaiju until you mint.
        </p>

        {done && (
          <p role="status" className="mt-3 rounded-lg border border-green-300/40 bg-green-300/10 p-3 text-sm text-green-100">
            Purchase complete. The ETH can take a few minutes to reach your wallet. Close this window to carry on.
          </p>
        )}
        {failed && !done && (
          <p role="alert" className="mt-3 rounded-lg border border-red-300/40 bg-red-300/10 p-3 text-sm text-red-100">
            The purchase did not go through. If you were charged, the payment provider&rsquo;s receipt says what
            happens next. You can try again below.
          </p>
        )}

        <div className="mt-4 flex justify-center">
          {thirdwebClient ? (
            <BuyWidget
              client={thirdwebClient}
              chain={ethereum}
              amount={amountEth}
              title="Add ETH"
              paymentMethods={['card', 'crypto']}
              tokenEditable={false}
              showThirdwebBranding={false}
              theme="dark"
              connectOptions={{ wallets: WALLETS, appMetadata: APP_METADATA }}
              onSuccess={() => {
                setDone(true)
                setFailed(false)
                onFunded()
              }}
              onError={error => {
                console.error('Top-up failed:', error)
                setFailed(true)
              }}
            />
          ) : (
            <p role="status" className="text-sm text-white/80">Adding funds is unavailable right now.</p>
          )}
        </div>
      </div>
    </div>
  )
}
