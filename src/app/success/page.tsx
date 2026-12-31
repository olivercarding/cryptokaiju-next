// src/app/success/page.tsx
// Shipping claim for minted Kaiju: address, shipping payment in ETH, order.
//
// The list of Kaiju comes from the mint recorded in this browser
// (src/lib/shippingClaims.ts) or, on another device, from the mint transaction
// looked up on-chain. Payment and address are kept until the order is saved, so
// a failed save can be retried after a reload without paying twice.
'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { CheckCircle, Package, ArrowRight, Wallet, MapPin, AlertCircle, Search } from 'lucide-react'
import { useActiveAccount, useActiveWallet, useActiveWalletConnectionStatus } from 'thirdweb/react'
import { prepareTransaction, toWei } from 'thirdweb'
import { ethereum } from 'thirdweb/chains'
import { thirdwebClient } from '@/lib/thirdweb'
import dynamic from 'next/dynamic'
import FundsPanel from '@/components/checkout/FundsPanel'
import { fundsNeeded, shortfallWei, topUpAmountEth } from '@/lib/checkout'
import { useEthPrice } from '@/lib/hooks/useEthPrice'
import { useWalletFunds } from '@/lib/hooks/useWalletFunds'
import { sendOnMainnet } from '@/lib/sendOnMainnet'
import { readShipTo } from '@/lib/shipTo'
import { readCalls, readReceipt } from '@/lib/chainRead'
import { decodeTokenDetails, tokenDetailsCall } from '@/lib/kaijuAbi'
import { WALLET_UNAVAILABLE_MESSAGE, walletConfigured } from '@/lib/walletConfig'
import Header from '@/components/layout/Header'
import { firstInvalidField, shippingFormErrors, type ShippingFormErrors } from '@/lib/shippingForm'
import SharedConnectButton from '@/components/shared/SharedConnectButton'
import {
  SHIPPING_COUNTRIES as COUNTRIES,
  SHIPPING_PAYMENT_ADDRESS as PAYMENT_ADDRESS,
  getShippingRateUSD,
} from '@/lib/shipping'
import { EMPTY_SHIPPING_INFO, type OrderCheckResponse, type OrderRequest, type OrderShippingInfo } from '@/lib/orderTypes'
import {
  browserStorage,
  completeOrder,
  confirmMint,
  getDraft,
  getOpenClaims,
  getOrderNumbers,
  recordMint,
  removeMint,
  saveDraft,
  updateClaimNfts,
  type ClaimNFT,
  type MintClaim,
} from '@/lib/shippingClaims'
import { findMintedTokenIds, MINT_LOOKUP_MESSAGES, tokenUriToIpfsPath } from '@/lib/mintLookup'

const SUPPORT_URL = 'https://discord.gg/yMZtRgTps8'
// The window for adding funds is fetched only when someone opens it.
const TopUpDialog = dynamic(() => import('@/components/checkout/TopUpDialog'), { ssr: false })

// How long to keep asking the server to save an order while the payment
// transaction is still being confirmed on the network.
const SAVE_RETRY_DELAY_MS = 6000
const SAVE_MAX_ATTEMPTS = 40 // about four minutes

const TX_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/

interface Payment {
  txHash: string
  from: string
  nfcIds: string[]
  sentAt: number
}


const inputClass =
  'w-full p-3 rounded-lg bg-white/10 border border-white/20 text-white placeholder-white/50 focus:border-kaiju-pink focus:outline-none'

function Field({
  id, label, value, onChange, required, type = 'text', placeholder, autoComplete, wide, error,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  type?: string
  placeholder?: string
  autoComplete?: string
  wide?: boolean
  /** What is wrong with this field, shown under it and read out with it. */
  error?: string
}) {
  return (
    <div className={wide ? 'md:col-span-2' : undefined}>
      <label htmlFor={id} className="block text-sm font-medium mb-2">
        {label}{required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass}${error ? ' border-red-300' : ''}`}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm text-red-200">{error}</p>
      )}
    </div>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className="pt-32 pb-16 px-6 min-h-screen bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy text-white">
        {children}
      </main>
    </>
  )
}

export default function SuccessPage() {
  const account = useActiveAccount()
  // True while a wallet connected on an earlier visit is being restored.
  const reconnecting = useActiveWalletConnectionStatus() === 'connecting'
  const wallet = account?.address ? account.address.toLowerCase() : null
  const activeWallet = useActiveWallet()
  // True from the press of "Pay" until the wallet has sent the payment.
  const [isPending, setIsPending] = useState(false)
  const [showTopUp, setShowTopUp] = useState(false)

  const [hydrated, setHydrated] = useState(false)
  const [claims, setClaims] = useState<MintClaim[]>([])
  const [savedOrderNumbers, setSavedOrderNumbers] = useState<string[]>([])
  const [formData, setFormData] = useState<OrderShippingInfo>(EMPTY_SHIPPING_INFO)
  const [currentStep, setCurrentStep] = useState(1)
  const [payment, setPayment] = useState<Payment | null>(null)
  const [orderNumber, setOrderNumber] = useState<string | null>(null)
  const [confirmedSummary, setConfirmedSummary] = useState<{ count: number; estimatedDays: string } | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<ShippingFormErrors>({})
  const [saveStatus, setSaveStatus] = useState<string | null>(null)
  const [lookupHash, setLookupHash] = useState('')
  const [lookupBusy, setLookupBusy] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const resumedFor = useRef<string | null>(null)

  useEffect(() => setHydrated(true), [])

  /* ------------------------------ stored mints ------------------------------ */

  const refreshClaims = useCallback(() => {
    if (!wallet) {
      setClaims([])
      setSavedOrderNumbers([])
      return
    }
    const storage = browserStorage()
    setClaims(getOpenClaims(storage, wallet))
    setSavedOrderNumbers(getOrderNumbers(storage, wallet))
  }, [wallet])

  // Load this wallet's mints, and resume an order that was paid but not saved.
  useEffect(() => {
    refreshClaims()
    if (!wallet) return
    const draft = getDraft(browserStorage(), wallet)
    // The destination picked before the mint, unless a started order says otherwise.
    const shipTo = readShipTo(browserStorage())
    if (!draft && shipTo) setFormData(previous => ({ ...previous, country: shipTo }))
    if (draft) {
      setFormData({ ...EMPTY_SHIPPING_INFO, ...draft.form })
      if (draft.payment) {
        setPayment(draft.payment)
        setCurrentStep(2)
      }
    }
  }, [wallet, refreshClaims])

  // Mints recorded when the transaction was sent may not have been confirmed
  // before the tab was closed: check them on-chain.
  const unconfirmed = claims.filter(claim => !claim.confirmed)
  const unconfirmedKey = unconfirmed.map(claim => claim.mintTxHash).join(',')
  const checkUnconfirmed = useCallback(async () => {
    const storage = browserStorage()
    for (const mintTxHash of unconfirmedKey.split(',').filter(Boolean)) {
      try {
        const receipt = await readReceipt(mintTxHash)
        // No receipt yet means not mined yet: leave it as confirming.
        if (!receipt) continue
        if (receipt.status === 'success') confirmMint(storage, mintTxHash)
        else removeMint(storage, mintTxHash)
      } catch {
        // The network is unreachable: leave it as confirming.
      }
    }
    refreshClaims()
  }, [unconfirmedKey, refreshClaims])

  useEffect(() => {
    if (!unconfirmedKey) return
    checkUnconfirmed()
    const timer = setInterval(checkUnconfirmed, 15000)
    return () => clearInterval(timer)
  }, [unconfirmedKey, checkUnconfirmed])

  const confirmedNfts = useMemo(
    () => claims.filter(claim => claim.confirmed).flatMap(claim => claim.nfts),
    [claims]
  )

  // Once a payment is sent, the order is for exactly the Kaiju that were paid for.
  const orderNfts: ClaimNFT[] = useMemo(() => {
    if (!payment) return confirmedNfts
    return payment.nfcIds.map(
      nfcId => confirmedNfts.find(nft => nft.nfcId === nfcId) ?? { nfcId, tokenUri: '', birthday: 0 }
    )
  }, [payment, confirmedNfts])

  // Fill in names and artwork that were not stored with the mint.
  const missingMetadataKey = confirmedNfts.filter(nft => !nft.name && nft.tokenUri).map(nft => nft.nfcId).join(',')
  useEffect(() => {
    if (!missingMetadataKey) return
    let cancelled = false
    const load = async () => {
      const updates: ClaimNFT[] = []
      for (const nft of confirmedNfts.filter(n => !n.name && n.tokenUri)) {
        try {
          const response = await fetch(`/api/ipfs/${tokenUriToIpfsPath(nft.tokenUri)}`, { signal: AbortSignal.timeout(15000) })
          if (!response.ok) continue
          const metadata = await response.json()
          if (typeof metadata?.name === 'string') {
            updates.push({ ...nft, name: metadata.name, image: typeof metadata.image === 'string' ? metadata.image : undefined })
          }
        } catch {
          // Artwork is cosmetic here; the order does not depend on it.
        }
      }
      if (!cancelled && updates.length > 0) {
        updateClaimNfts(browserStorage(), updates)
        refreshClaims()
      }
    }
    load()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingMetadataKey])

  /* --------------------------------- price --------------------------------- */

  // Never guessed: payment stays disabled until a price loads.
  const { price, reload: loadPrice } = useEthPrice()

  const rate = getShippingRateUSD(formData.country)
  const itemCount = orderNfts.length
  const totalCostUSD = rate.priceUSD * itemCount
  // Rounded up to the next millionth of an ETH so rounding never underpays.
  const totalCostETH = price.status === 'ready' ? Math.ceil((totalCostUSD / price.usd) * 1e6) / 1e6 : null
  const perItemETH = price.status === 'ready' ? rate.priceUSD / price.usd : null

  // Whether the wallet can cover the payment and its network fee. Only looked
  // at on the payment step, before a payment has been sent.
  const checkingFunds = currentStep === 2 && !payment && itemCount > 0
  const { funds, refresh: refreshFunds } = useWalletFunds(wallet, checkingFunds)
  const needed = checkingFunds
    ? fundsNeeded({
        boxes: 0,
        mintPriceWei: null,
        shippingUsd: totalCostUSD,
        ethPriceUsd: price.status === 'ready' ? price.usd : null,
        gasPriceWei: funds.status === 'ready' ? funds.gasPriceWei : null,
      })
    : null
  const shortWei = needed && funds.status === 'ready' ? shortfallWei(needed.totalWei, funds.balanceWei) : BigInt(0)
  const countryLabel =
    formData.country === 'OTHER' && formData.countryName.trim()
      ? formData.countryName.trim()
      : COUNTRIES.find(c => c.code === formData.country)?.name

  /* ---------------------------------- form ---------------------------------- */

  const handleInputChange = (field: keyof OrderShippingInfo, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    // A field being corrected stops showing its error.
    setFieldErrors(prev => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  // Each problem is shown beside its field; focus moves to the first one so
  // keyboard and screen-reader users land where the fix is needed.
  const goToPayment = () => {
    const problems = shippingFormErrors(formData)
    const first = firstInvalidField(problems)
    setFieldErrors(problems)
    if (first) {
      const count = Object.keys(problems).length
      setError(count === 1 ? 'One field needs your attention.' : `${count} fields need your attention.`)
      document.getElementById(first)?.focus()
      return
    }
    setError(null)
    if (wallet) saveDraft(browserStorage(), { wallet, form: formData })
    setCurrentStep(2)
  }

  /* ------------------------------- save order ------------------------------- */

  // The server checks the payment on-chain, so while the transaction is still
  // confirming it answers "retryable" and we ask again.
  const submitOrder = useCallback(async (paid: Payment, form: OrderShippingInfo, nfts: ClaimNFT[]) => {
    setIsSubmitting(true)
    setError(null)

    const payload: OrderRequest = {
      transactionHash: paid.txHash,
      walletAddress: paid.from,
      mintedNFTs: nfts.map(nft => ({ nfcId: nft.nfcId, name: nft.name || 'Unknown Kaiju', tokenUri: nft.tokenUri })),
      shippingInfo: form,
    }

    let lastMessage = 'Failed to submit order'

    try {
      for (let attempt = 1; attempt <= SAVE_MAX_ATTEMPTS; attempt++) {
        let retryable = false
        try {
          const response = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          const result = await response.json().catch(() => ({}))

          if (response.ok && result.orderNumber) {
            completeOrder(browserStorage(), paid.from, paid.nfcIds, result.orderNumber)
            setConfirmedSummary({ count: nfts.length, estimatedDays: getShippingRateUSD(form.country).estimatedDays })
            setOrderNumber(result.orderNumber)
            setSaveStatus(null)
            setCurrentStep(3)
            return
          }

          lastMessage = result.error || lastMessage
          retryable = Boolean(result.retryable)
          if (result.code === 'payment_pending') {
            setSaveStatus('Payment sent. Waiting for the network to confirm it...')
          } else if (retryable) {
            setSaveStatus('Payment sent. Saving your order...')
          }
        } catch {
          // Network error: the payment is already sent, so keep trying.
          retryable = true
          lastMessage = 'Could not reach the server'
        }

        if (!retryable) break
        await new Promise(resolve => setTimeout(resolve, SAVE_RETRY_DELAY_MS))
      }

      setSaveStatus(null)
      setError(
        `${lastMessage.replace(/\.$/, '')}. Your payment was sent and you will not be charged again. ` +
        `Use "Try saving again", or contact support with your transaction hash.`
      )
    } finally {
      setIsSubmitting(false)
    }
  }, [])

  // After a reload with a payment that was sent but not saved, try the save once.
  useEffect(() => {
    if (!payment || orderNumber || isSubmitting) return
    if (resumedFor.current === payment.txHash) return
    if (orderNfts.length === 0) return
    resumedFor.current = payment.txHash
    submitOrder(payment, formData, orderNfts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payment, orderNumber, orderNfts.length])

  /* --------------------------------- payment -------------------------------- */

  const handlePay = async () => {
    // Never send a second payment for the same order: only retry the save.
    if (payment) {
      await submitOrder(payment, formData, orderNfts)
      return
    }

    if (!account || !wallet) {
      setError('Please connect your wallet to pay for shipping')
      return
    }
    if (totalCostETH === null) {
      setError('The ETH price could not be loaded, so the shipping amount is unknown. Please retry.')
      return
    }
    const client = thirdwebClient
    if (!client) {
      setError(WALLET_UNAVAILABLE_MESSAGE)
      return
    }

    // A wallet holding less than the payment cannot send it: offer to add
    // funds instead of sending something that fails.
    const amountWei = toWei(totalCostETH.toFixed(6))
    if (funds.status === 'ready' && funds.balanceWei < amountWei) {
      setError('Your wallet does not hold enough ETH for the shipping payment yet. Add funds, then press Pay again. You have not been charged.')
      setShowTopUp(true)
      return
    }

    setIsSubmitting(true)
    setError(null)
    const payer = wallet
    const nfts = orderNfts
    const nfcIds = nfts.map(nft => nft.nfcId)
    const form = formData

    let paid: Payment
    try {
      // Before taking payment: can the order be saved, and is it a duplicate?
      setSaveStatus('Checking your order...')
      const response = await fetch('/api/orders/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nfcIds }),
      })
      const check = (await response.json().catch(() => null)) as OrderCheckResponse | null
      setSaveStatus(null)

      if (!response.ok || !check || !check.ready) {
        setError('We cannot take shipping orders right now. You have not been charged. Please try again later.')
        setIsSubmitting(false)
        return
      }
      if (check.alreadyOrdered.length > 0) {
        setError(
          `A shipping order already exists for ${check.alreadyOrdered.length === nfcIds.length ? 'these Kaiju' : 'some of these Kaiju'}. ` +
          'You have not been charged. If you did not place it, please contact support.'
        )
        setIsSubmitting(false)
        return
      }

      const transaction = prepareTransaction({
        to: PAYMENT_ADDRESS,
        value: amountWei,
        chain: ethereum,
        client,
      })

      let txHash: string
      setIsPending(true)
      try {
        txHash = (await sendOnMainnet(activeWallet, transaction)).transactionHash
      } catch (err) {
        console.error('Shipping payment failed:', err)
        setError('The payment was not sent, so nothing was charged. Please try again.')
        setIsSubmitting(false)
        return
      } finally {
        setIsPending(false)
      }
      paid = { txHash, from: payer, nfcIds, sentAt: Date.now() }
    } catch (err) {
      console.error('Error preparing shipping payment:', err)
      setSaveStatus(null)
      setError('We could not start the payment. You have not been charged. Please try again.')
      setIsSubmitting(false)
      return
    }

    // The payment is on its way. Store it before anything else, so it
    // survives a reload, then save the order. Nothing below may report
    // "not charged".
    saveDraft(browserStorage(), { wallet: payer, form, payment: paid })
    resumedFor.current = paid.txHash
    setPayment(paid)
    setSaveStatus('Payment sent. Saving your order...')
    await submitOrder(paid, form, nfts)
  }

  /* ------------------------- find a mint on-chain --------------------------- */

  const handleLookup = async () => {
    if (!wallet) return
    const hash = lookupHash.trim()
    if (!TX_HASH_PATTERN.test(hash)) {
      setLookupError('Enter the full transaction hash: 0x followed by 64 characters.')
      return
    }

    setLookupBusy(true)
    setLookupError(null)
    try {
      // A failure to read the chain is reported as such by the catch below,
      // never as "not found".
      const receipt = await readReceipt(hash)
      if (!receipt) {
        setLookupError('That transaction was not found. If you just sent it, wait a minute and try again.')
        return
      }

      const found = findMintedTokenIds(receipt, wallet)
      if (!found.ok) {
        setLookupError(MINT_LOOKUP_MESSAGES[found.reason])
        return
      }

      const answers = await readCalls('kaiju', found.tokenIds.map(tokenId => tokenDetailsCall(tokenId.toString())))
      const nfts: ClaimNFT[] = []
      for (const answer of answers) {
        const details = answer ? decodeTokenDetails(answer) : null
        if (!details) throw new Error('Token details could not be read')
        nfts.push({ nfcId: details.nfcId, tokenUri: tokenUriToIpfsPath(details.tokenURI), birthday: Number(details.birthDate) })
      }

      recordMint(browserStorage(), { mintTxHash: hash, wallet, nfts, confirmed: true })
      setLookupHash('')
      refreshClaims()
    } catch (err) {
      console.error('Mint lookup failed:', err)
      setLookupError('We could not read that transaction from the network. Please try again.')
    } finally {
      setLookupBusy(false)
    }
  }

  /* ---------------------------------- views --------------------------------- */

  if (!hydrated) {
    return (
      <Shell>
        <div className="max-w-2xl mx-auto text-center text-white/70" role="status">Loading...</div>
      </Shell>
    )
  }

  // Order saved in this visit.
  if (currentStep === 3 && orderNumber) {
    return (
      <Shell>
        <div className="max-w-2xl mx-auto text-center bg-white/10 backdrop-blur-sm rounded-2xl p-8 border border-white/20">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-6"
          >
            <CheckCircle className="text-white" size={40} />
          </motion.div>

          <h1 className="text-3xl font-bold mb-4">Order Confirmed!</h1>
          <p className="text-xl text-white/80 mb-6">
            Your order #{orderNumber} has been saved and your payment received.
          </p>

          {payment && (
            <div className="bg-white/5 rounded-lg p-4 mb-6">
              <div className="text-sm text-white/70 mb-1">Transaction Hash:</div>
              <a
                href={`https://etherscan.io/tx/${payment.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-kaiju-pink-light hover:text-white transition-colors font-mono text-sm break-all"
              >
                {payment.txHash}
              </a>
            </div>
          )}

          <div className="bg-white/5 rounded-lg p-6 mb-8 text-left">
            <h2 className="font-semibold mb-4">What happens next?</h2>
            <ol className="space-y-3 text-sm list-decimal list-inside">
              <li>We prepare your physical collectible{confirmedSummary && confirmedSummary.count > 1 ? 's' : ''} for shipping.</li>
              <li>We email you a tracking number once it ships.</li>
              {confirmedSummary && <li>Estimated delivery: {confirmedSummary.estimatedDays}.</li>}
            </ol>
            <p className="text-sm text-white/70 mt-4">
              Keep your order number. Questions? <a className="text-kaiju-pink-light underline" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">Ask us on Discord</a>.
            </p>
          </div>

          <a
            href="/my-kaiju"
            className="inline-block bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold text-lg px-8 py-4 rounded-xl shadow-xl border-2 border-kaiju-pink/50 hover:shadow-kaiju-pink/25 transition-all duration-300"
          >
            View My Collection
          </a>
        </div>
      </Shell>
    )
  }

  if (!account) {
    return (
      <Shell>
        <div className="max-w-2xl mx-auto text-center">
          <Wallet className="w-16 h-16 text-kaiju-pink-light mx-auto mb-6" />
          <h1 className="text-3xl font-bold mb-4">Claim Your Physical Collectibles</h1>
          <p className="text-white/80 mb-8" role="status">
            {!walletConfigured
              ? 'A wallet cannot be connected right now, so shipping details cannot be entered. Please come back to this page later.'
              : reconnecting
              ? 'Reconnecting your wallet…'
              : 'Connect the wallet you minted with to enter shipping details for your Kaiju.'}
          </p>
          {walletConfigured && (
            <div className="flex justify-center">
              <SharedConnectButton />
            </div>
          )}
        </div>
      </Shell>
    )
  }

  // Connected, but nothing to ship from this browser's records.
  if (orderNfts.length === 0) {
    return (
      <Shell>
        <div className="max-w-2xl mx-auto">
          <h1 className="text-3xl font-bold mb-6 text-center">Claim Your Physical Collectibles</h1>

          {savedOrderNumbers.length > 0 && (
            <div className="bg-green-500/10 border border-green-500/30 rounded-2xl p-6 mb-6">
              <div className="flex items-center gap-3 mb-2">
                <CheckCircle className="text-green-400" size={22} />
                <h2 className="font-bold text-lg">Your shipping order is confirmed</h2>
              </div>
              <p className="text-white/80 text-sm">
                Order{savedOrderNumbers.length > 1 ? 's' : ''}: {savedOrderNumbers.map(n => `#${n}`).join(', ')}. There is nothing more to pay.
              </p>
            </div>
          )}

          {unconfirmed.length > 0 && (
            <div className="bg-blue-500/10 border border-blue-500/30 rounded-2xl p-6 mb-6" role="status">
              <h2 className="font-bold text-lg mb-2">Your mint is still confirming</h2>
              <p className="text-white/80 text-sm mb-4">
                This page updates by itself once the network confirms your mint transaction.
              </p>
              <button onClick={checkUnconfirmed} className="py-2 px-4 rounded-lg bg-white/10 border border-white/20 font-semibold hover:bg-white/20 transition-colors">
                Check again
              </button>
            </div>
          )}

          <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6 border border-white/20">
            <div className="flex items-center gap-3 mb-2">
              <Search className="text-kaiju-pink-light" size={22} />
              <h2 className="font-bold text-lg">Find my mint</h2>
            </div>
            <p className="text-white/80 text-sm mb-4">
              Minted on another device or browser? Paste your mint transaction hash and we will read your Kaiju from the blockchain.
              You can find it in your wallet&apos;s activity or on{' '}
              <a className="text-kaiju-pink-light underline" href={`https://etherscan.io/address/${account.address}`} target="_blank" rel="noopener noreferrer">
                Etherscan
              </a>.
            </p>
            <label htmlFor="mint-tx" className="block text-sm font-medium mb-2">Mint transaction hash</label>
            <input
              id="mint-tx"
              type="text"
              value={lookupHash}
              onChange={(e) => setLookupHash(e.target.value)}
              className={`${inputClass} font-mono text-sm`}
              placeholder="0x..."
              autoComplete="off"
              spellCheck={false}
            />
            {lookupError && (
              <p className="text-red-200 text-sm mt-3" role="alert">{lookupError}</p>
            )}
            <button
              onClick={handleLookup}
              disabled={lookupBusy || !lookupHash.trim()}
              className="w-full mt-4 bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold py-3 rounded-xl border-2 border-kaiju-pink/50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {lookupBusy ? 'Looking up...' : 'Find my Kaiju'}
            </button>
          </div>

          <p className="text-center text-white/70 text-sm mt-6">
            Need help? <a className="text-kaiju-pink-light underline" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">Ask us on Discord</a>
            {' '}or go <Link className="text-kaiju-pink-light underline" href="/#hero">back to mint</Link>.
          </p>
        </div>
      </Shell>
    )
  }

  const busy = isSubmitting || isPending
  const plural = itemCount > 1 ? 's' : ''

  return (
    <Shell>
      <div className="max-w-4xl mx-auto">

        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-black mb-4">Claim Your Physical Collectibles</h1>
          <p className="text-xl text-white/90 max-w-2xl mx-auto">
            You have {itemCount} Kaiju waiting for shipping details.
            Complete your order to receive your physical collectible{plural}.
          </p>
        </motion.div>

        {/* Progress Steps */}
        <div className="flex justify-center mb-12" role="img" aria-label={`Step ${currentStep} of 3`}>
          <div className="flex items-center space-x-4">
            {[1, 2, 3].map((step) => (
              <div key={step} className="flex items-center">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border-2 ${
                  currentStep >= step ? 'bg-kaiju-pink border-kaiju-pink text-white' : 'border-white/30 text-white/50'
                }`}>
                  {step}
                </div>
                {step < 3 && <div className={`w-16 h-0.5 ${currentStep > step ? 'bg-kaiju-pink' : 'bg-white/30'}`} />}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Left Column - Order summary */}
          <div className="lg:col-span-1">
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6 border border-white/20 sticky top-8">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <Package className="text-kaiju-pink-light" size={20} />
                Your Order
              </h2>

              <div className="space-y-4 mb-6">
                {orderNfts.map((nft, index) => (
                  <div key={nft.nfcId} className="flex items-center gap-3 p-3 bg-white/5 rounded-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={nft.image || '/images/placeholder-kaiju.png'}
                      alt={nft.name || 'Kaiju'}
                      className="w-12 h-12 rounded-lg object-cover"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm">{nft.name || `Kaiju #${index + 1}`}</div>
                      <div className="text-xs text-white/60 truncate" title={nft.nfcId}>NFC: {nft.nfcId}</div>
                    </div>
                  </div>
                ))}
              </div>

              {unconfirmed.length > 0 && (
                <p className="text-xs text-blue-200 mb-4" role="status">
                  {unconfirmed.length} more mint{unconfirmed.length > 1 ? 's are' : ' is'} still confirming and can be claimed afterwards.
                </p>
              )}

              <div className="border-t border-white/20 pt-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Items ({itemCount})</span>
                  <span>Physical collectibles</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Shipping to {countryLabel}</span>
                  <div className="text-right">
                    <div>${rate.priceUSD.toFixed(2)} each</div>
                    {perItemETH !== null && <div className="text-xs text-white/60">≈ Ξ{perItemETH.toFixed(6)}</div>}
                  </div>
                </div>
                <div className="flex justify-between font-bold text-lg border-t border-white/20 pt-2">
                  <span>Total</span>
                  <div className="text-right">
                    <div>{totalCostETH !== null ? `Ξ${totalCostETH.toFixed(6)}` : price.status === 'failed' ? 'Unavailable' : 'Loading...'}</div>
                    <div className="text-sm text-white/60">${totalCostUSD.toFixed(2)} USD</div>
                  </div>
                </div>
                <div className="text-xs text-white/60 text-center">Estimated delivery: {rate.estimatedDays}</div>
              </div>
            </div>
          </div>

          {/* Right Column - Form */}
          <div className="lg:col-span-2">
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-8 border border-white/20">

              {/* Step 1: Shipping Information */}
              {currentStep === 1 && (
                <form onSubmit={(e) => { e.preventDefault(); goToPayment() }} noValidate>
                  <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
                    <MapPin className="text-kaiju-pink-light" size={24} aria-hidden="true" />
                    Shipping Information
                  </h2>

                  <p className="mb-6 text-sm text-white/80">Fields marked * are required.</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Field id="firstName" error={fieldErrors.firstName} label="First Name" required value={formData.firstName} onChange={v => handleInputChange('firstName', v)} autoComplete="given-name" />
                    <Field id="lastName" error={fieldErrors.lastName} label="Last Name" required value={formData.lastName} onChange={v => handleInputChange('lastName', v)} autoComplete="family-name" />
                    <Field id="email" error={fieldErrors.email} label="Email Address" required type="email" value={formData.email} onChange={v => handleInputChange('email', v)} autoComplete="email" />
                    <Field id="phone" error={fieldErrors.phone} label="Phone Number" type="tel" value={formData.phone} onChange={v => handleInputChange('phone', v)} autoComplete="tel" />
                    <Field id="address1" error={fieldErrors.address1} label="Street Address" required wide value={formData.address1} onChange={v => handleInputChange('address1', v)} autoComplete="address-line1" />
                    <Field id="address2" error={fieldErrors.address2} label="Apartment, suite, etc." wide value={formData.address2} onChange={v => handleInputChange('address2', v)} autoComplete="address-line2" />
                    <Field id="city" error={fieldErrors.city} label="City" required value={formData.city} onChange={v => handleInputChange('city', v)} autoComplete="address-level2" />
                    <Field id="state" error={fieldErrors.state} label="State/Province" value={formData.state} onChange={v => handleInputChange('state', v)} autoComplete="address-level1" />
                    <Field id="postalCode" error={fieldErrors.postalCode} label="Postal Code" required value={formData.postalCode} onChange={v => handleInputChange('postalCode', v)} autoComplete="postal-code" />

                    <div>
                      <label htmlFor="country" className="block text-sm font-medium mb-2">Country<span aria-hidden="true"> *</span></label>
                      <select
                        id="country"
                        name="country"
                        autoComplete="country"
                        value={formData.country}
                        onChange={(e) => handleInputChange('country', e.target.value)}
                        className="w-full p-3 rounded-lg bg-white/10 border border-white/20 text-white focus:border-kaiju-pink focus:outline-none"
                        required
                      >
                        {COUNTRIES.map(country => (
                          <option key={country.code} value={country.code} className="bg-kaiju-navy">
                            {country.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {formData.country === 'OTHER' && (
                      <Field id="countryName" error={fieldErrors.countryName} label="Which country?" required wide value={formData.countryName} onChange={v => handleInputChange('countryName', v)} autoComplete="country-name" />
                    )}

                    <div className="md:col-span-2">
                      <label htmlFor="specialInstructions" className="block text-sm font-medium mb-2">Special Instructions</label>
                      <textarea
                        id="specialInstructions"
                        name="specialInstructions"
                        value={formData.specialInstructions}
                        onChange={(e) => handleInputChange('specialInstructions', e.target.value)}
                        className={inputClass}
                        maxLength={500}
                        rows={3}
                      />
                    </div>
                  </div>

                  {error && (
                    <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mt-6" role="alert">
                      <div className="flex items-center gap-3">
                        <AlertCircle className="text-red-400 flex-shrink-0" size={20} />
                        <span className="text-red-200">{error}</span>
                      </div>
                    </div>
                  )}

                  <p className="mt-6 text-sm text-white/70">
                    We use these details only to deliver your order and to contact you about it. They are saved with
                    your order and shared with the delivery company.{' '}
                    <a href="/privacy/" target="_blank" rel="noopener" className="underline hover:text-white">
                      Privacy policy
                    </a>{' '}
                    (opens in a new tab).
                  </p>

                  <button
                    type="submit"
                    className="w-full mt-4 bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold text-lg py-4 rounded-xl shadow-xl border-2 border-kaiju-pink/50 hover:shadow-kaiju-pink/25 transition-all duration-300 flex items-center justify-center gap-3"
                  >
                    Continue to Payment
                    <ArrowRight size={20} />
                  </button>
                </form>
              )}

              {/* Step 2: ETH Payment */}
              {currentStep === 2 && (
                <div>
                  <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
                    <Wallet className="text-kaiju-pink-light" size={24} />
                    {payment ? 'Saving Your Order' : 'ETH Payment'}
                  </h2>

                  <div className="bg-white/5 rounded-lg p-6 mb-6">
                    <h3 className="font-semibold mb-4">Order Summary</h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span>{itemCount} Physical Collectible{plural}</span>
                        <span>Included with NFT</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Shipping to {countryLabel} ({rate.estimatedDays})</span>
                        <span>${totalCostUSD.toFixed(2)} USD</span>
                      </div>
                      {!payment && (
                        <div className="border-t border-white/20 pt-2 flex justify-between font-bold">
                          <span>Total Payment</span>
                          <span>{totalCostETH !== null ? `Ξ${totalCostETH.toFixed(6)}` : 'Unavailable'}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {!payment && price.status === 'failed' && (
                    <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6" role="alert">
                      <p className="text-red-200 text-sm mb-3">
                        We could not load the current ETH price, so the shipping amount cannot be calculated. Nothing has been charged.
                      </p>
                      <button onClick={loadPrice} className="py-2 px-4 rounded-lg bg-white/10 border border-white/20 font-semibold hover:bg-white/20 transition-colors">
                        Retry
                      </button>
                    </div>
                  )}

                  {!payment && (
                    <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4 mb-6 text-sm text-blue-200">
                      Your shipping payment is sent from your wallet as ETH. The amount is ${totalCostUSD.toFixed(2)} at the current ETH price.
                    </div>
                  )}

                  {checkingFunds && (
                    <div className="mb-6">
                      <FundsPanel
                        needed={needed}
                        funds={funds}
                        ethPriceUsd={price.status === 'ready' ? price.usd : null}
                        shippingLabel={`Shipping to ${countryLabel}`}
                        canTopUp={!!thirdwebClient}
                        onTopUp={() => setShowTopUp(true)}
                        onRefresh={refreshFunds}
                      />
                    </div>
                  )}

                  {showTopUp && (
                    <TopUpDialog
                      amountEth={topUpAmountEth(shortWei)}
                      covers="shipping and network fees"
                      onClose={() => {
                        setShowTopUp(false)
                        refreshFunds()
                      }}
                      onFunded={refreshFunds}
                    />
                  )}

                  {saveStatus && (
                    <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4 mb-6 text-sm text-blue-200" role="status">
                      {saveStatus}
                    </div>
                  )}

                  {payment && (
                    <div className="bg-white/5 rounded-lg p-4 mb-6">
                      <div className="text-sm text-white/70 mb-1">Your payment transaction:</div>
                      <a
                        href={`https://etherscan.io/tx/${payment.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-kaiju-pink-light hover:text-white transition-colors font-mono text-sm break-all"
                      >
                        {payment.txHash}
                      </a>
                    </div>
                  )}

                  {error && (
                    <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6" role="alert">
                      <div className="flex items-start gap-3">
                        <AlertCircle className="text-red-400 flex-shrink-0 mt-0.5" size={20} />
                        <div className="text-red-200">
                          {error}
                          {payment && (
                            <> <a className="underline" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">Contact support</a>.</>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-4">
                    <button
                      onClick={() => { setError(null); setCurrentStep(1) }}
                      disabled={busy || !!payment}
                      className="flex-1 py-4 px-6 rounded-xl bg-white/10 border border-white/20 text-white font-semibold hover:bg-white/20 transition-colors disabled:opacity-50"
                    >
                      Back to Shipping
                    </button>

                    <button
                      onClick={handlePay}
                      disabled={busy || (!payment && totalCostETH === null)}
                      className="flex-1 bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold text-lg py-4 rounded-xl shadow-xl border-2 border-kaiju-pink/50 hover:shadow-kaiju-pink/25 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                    >
                      {busy ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          {payment ? 'Saving Order...' : 'Sending Payment...'}
                        </>
                      ) : payment ? (
                        <>Try saving again</>
                      ) : totalCostETH === null ? (
                        <>Price unavailable</>
                      ) : (
                        <>
                          <Wallet size={20} />
                          Pay Ξ{totalCostETH.toFixed(6)}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  )
}
