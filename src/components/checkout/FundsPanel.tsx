// src/components/checkout/FundsPanel.tsx
'use client'

// What the wallet has to cover, what it holds, and a way to add the
// difference. Shown before a mint and before the shipping payment. It only
// reports numbers that were read: a line that could not be worked out says so
// and no total is invented.
import { formatWei, shortfallWei, weiToUsd, type FundsNeeded } from '@/lib/checkout'
import type { FundsState } from '@/lib/hooks/useWalletFunds'

export interface FundsPanelProps {
  /** Null while the mint price or network fee is unknown. */
  needed: FundsNeeded | null
  funds: FundsState
  ethPriceUsd: number | null
  /** Label for the mint line, e.g. "2 mystery boxes". Omitted when nothing is being minted. */
  mintLabel?: string
  /** The mint price for these boxes when it is known, so it still shows while the fee is not. */
  mintWei?: bigint | null
  /** Label for the shipping line, e.g. "Shipping to Japan". Omitted when no destination is chosen. */
  shippingLabel?: string
  /** Shown under the shipping line, or in its place when there is no destination. */
  shippingNote?: string
  /** False where no wallet service is set up, so funds cannot be added from here. */
  canTopUp: boolean
  onTopUp: () => void
  onRefresh: () => void
}

const usd = (value: number | null) => (value === null ? '' : ` (about $${value.toFixed(2)})`)

export default function FundsPanel({
  needed,
  funds,
  ethPriceUsd,
  mintLabel,
  mintWei = null,
  shippingLabel,
  shippingNote,
  canTopUp,
  onTopUp,
  onRefresh,
}: FundsPanelProps) {
  const balance = funds.status === 'ready' ? funds.balanceWei : null
  const short = needed && balance !== null ? shortfallWei(needed.totalWei, balance) : null
  const isShort = short !== null && short > BigInt(0)

  return (
    <div data-funds-panel className="bg-white/5 rounded-xl p-4 text-sm">
      <dl className="space-y-1">
        {mintLabel && (needed || mintWei !== null) && (
          <div className="flex justify-between gap-4">
            <dt className="text-white/70">{mintLabel}</dt>
            <dd className="text-white font-semibold">{formatWei(needed ? needed.mintWei : mintWei!)} ETH</dd>
          </div>
        )}
        {needed && shippingLabel && (
          <div className="flex justify-between gap-4">
            <dt className="text-white/70">{shippingLabel}</dt>
            <dd className="text-white font-semibold">
              {needed.shippingWei !== null ? `${formatWei(needed.shippingWei)} ETH` : 'Price unavailable'}
            </dd>
          </div>
        )}
        {needed && (
          <div className="flex justify-between gap-4">
            <dt className="text-white/70">Network fees (allowance)</dt>
            <dd className="text-white font-semibold">{formatWei(needed.feeWei)} ETH</dd>
          </div>
        )}
        {needed && (
          <div className="flex justify-between gap-4 border-t border-white/10 pt-1 mt-1">
            <dt className="text-white">{needed.shippingPriced ? 'Total to have in your wallet' : 'Total without shipping'}</dt>
            <dd className="text-white font-bold" data-funds-total>
              {formatWei(needed.totalWei)} ETH{usd(weiToUsd(needed.totalWei, ethPriceUsd))}
            </dd>
          </div>
        )}
        {balance !== null && (
          <div className="flex justify-between gap-4">
            <dt className="text-white/70">Your wallet holds</dt>
            <dd className="text-white/90" data-funds-balance>{formatWei(balance)} ETH</dd>
          </div>
        )}
      </dl>

      {shippingNote && <p className="text-white/70 text-xs mt-2">{shippingNote}</p>}

      {!needed && funds.status !== 'idle' && (
        <p role="status" className="text-white/70 text-xs mt-2">
          {funds.status === 'loading' ? (
            'Working out the total…'
          ) : (
            <>
              The network fee could not be read, so no total is shown.{' '}
              <button type="button" onClick={onRefresh} className="underline font-semibold hover:text-white">
                Check again
              </button>
            </>
          )}
        </p>
      )}

      {needed && funds.status === 'unknown' && (
        <p role="status" className="text-white/70 text-xs mt-2">
          We could not read your wallet balance.{' '}
          <button type="button" onClick={onRefresh} className="underline font-semibold hover:text-white">
            Check again
          </button>
        </p>
      )}

      {isShort && (
        <div role="status" data-funds-short className="mt-3 rounded-lg border border-yellow-300/40 bg-yellow-300/10 p-3">
          <p className="text-yellow-100">
            Your wallet is about <strong>{formatWei(short)} ETH</strong> short
            {usd(weiToUsd(short, ethPriceUsd))}.
          </p>
          {canTopUp && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onTopUp}
                data-top-up
                className="rounded-lg bg-white px-4 py-2 font-bold text-kaiju-navy hover:bg-kaiju-pink-light transition-colors"
              >
                Add funds by card or crypto
              </button>
              <button type="button" onClick={onRefresh} className="text-yellow-100 underline hover:text-white">
                I have added funds
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
