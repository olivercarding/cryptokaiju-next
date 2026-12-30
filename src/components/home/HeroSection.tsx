// src/components/home/HeroSection.tsx
'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { motion } from 'framer-motion'
import MysteryBox from '../shared/MysteryBox'
import MintSuccessModal from '../shared/MintSuccessModal'
import { useActiveAccount, useActiveWallet } from "thirdweb/react"
import { getContract, prepareContractCall, waitForReceipt } from "thirdweb"
import { ethereum } from "thirdweb/chains"
import { thirdwebClient, MERKLE_MINTER_ADDRESS, MERKLE_MINTER_ABI } from '@/lib/thirdweb'
import { useTotalSupply } from '@/lib/hooks/useTotalSupply'
import { CLAIM_API_URL, RELEASE_API_URL } from '@/lib/claimService'
import { useMintPrice } from '@/lib/hooks/useMintPrice'
import { browserStorage, confirmMint, recordMint, removeMint } from '@/lib/shippingClaims'
import { WALLET_UNAVAILABLE_MESSAGE, walletConfigured } from '@/lib/walletConfig'
import { openWalletConnect } from '@/lib/walletSession'
import { loopForever, scrollBehavior } from '@/lib/motion'
import HeroBackdrop from '@/components/shared/HeroBackdrop'
import FundsPanel from '@/components/checkout/FundsPanel'
import { fundsNeeded, shortfallWei, topUpAmountEth } from '@/lib/checkout'
import { useEthPrice } from '@/lib/hooks/useEthPrice'
import { useWalletFunds } from '@/lib/hooks/useWalletFunds'
import { sendOnMainnet } from '@/lib/sendOnMainnet'
import { SHIPPING_COUNTRIES, calculateShippingUSD } from '@/lib/shipping'
import { readShipTo, saveShipTo } from '@/lib/shipTo'

// The window for adding funds carries the wallet service's purchase screens,
// so it is fetched only when someone opens it.
const TopUpDialog = dynamic(() => import('@/components/checkout/TopUpDialog'), { ssr: false })
import { mysteryDesigns as boxDesigns } from '@/content/home'

type Notice = { kind: 'error' | 'info'; text: string }

interface HeroSectionProps {
  mysteryDesigns?: Array<{
    type: string
    essence: string
  }>
  onMint?: (quantity: number) => void
  onViewPossibilities?: () => void
}

interface UserClaim {
  nfcId: string;
  tokenUri: string;
  birthday: number;
  /** Lets the reservation be handed back if the collector removes the box. */
  reservationToken?: string;
}

interface MintedNFT {
  nfcId: string
  tokenUri: string
  birthday: number
}

// Contract-compatible type
interface ContractClaim {
  nfcId: `0x${string}`
  birthday: bigint
  tokenUri: string
}

export default function HeroSection({ 
  mysteryDesigns = boxDesigns,
  onMint,
  onViewPossibilities
}: HeroSectionProps) {
  
  const [numToMint, setNumToMint] = useState(0)
  const [userClaims, setUserClaims] = useState<UserClaim[]>([])
  const [proofs, setProofs] = useState<string[][]>([])
  const [isReserving, setIsReserving] = useState(false)
  const [minActive, setMinActive] = useState(false)
  const [plusActive, setPlusActive] = useState(true)
  
  // Modal state
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [mintedNFTs, setMintedNFTs] = useState<MintedNFT[]>([])

  // Inline messages (instead of browser alerts) and on-chain confirmation state
  const [notice, setNotice] = useState<Notice | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)

  // Thirdweb hooks
  const account = useActiveAccount()
  const wallet = useActiveWallet()
  // True from the press of "Mint" until the wallet has sent the transaction.
  const [isPending, setIsPending] = useState(false)

  // Where the toys will be sent, if the buyer says so before minting: it lets
  // the shipping cost be counted in the same top-up as the mint.
  const [shipTo, setShipTo] = useState<string | null>(null)
  const [showTopUp, setShowTopUp] = useState(false)
  useEffect(() => setShipTo(readShipTo(browserStorage())), [])
  const chooseShipTo = (code: string) => {
    const chosen = code || null
    setShipTo(chosen)
    saveShipTo(browserStorage(), chosen)
  }
  
  // Fetch total supply from blockchain
  const { totalSupply, isLoading: isLoadingSupply } = useTotalSupply()
  
  // Fetch current mint price from contract
  const { priceInETH, priceInWei, priceFormatted, isLoading: isLoadingPrice, retry: retryPrice } = useMintPrice()
  const [isRetryingPrice, setIsRetryingPrice] = useState(false)
  const handleRetryPrice = async () => {
    setIsRetryingPrice(true)
    await retryPrice()
    setIsRetryingPrice(false)
  }

  // Calculate costs using dynamic price from contract
  const pricePerBox = parseFloat(priceInETH)
  const totalMintCost = pricePerBox * numToMint
  // Minting and reserving need the price read from the contract. While it is
  // unknown nothing is offered for sale.
  const priceKnown = priceInWei > BigInt(0)
  const priceUnavailable = !isLoadingPrice && !priceKnown

  // What the wallet has to hold for this mint (and shipping, once a
  // destination is chosen), read only when there is something to add up.
  const addingUp = !!account && numToMint > 0
  const { price: ethPrice } = useEthPrice(addingUp && shipTo !== null)
  const ethPriceUsd = ethPrice.status === 'ready' ? ethPrice.usd : null
  const { funds, refresh: refreshFunds } = useWalletFunds(account?.address ?? null, addingUp)
  const gasPriceWei = funds.status === 'ready' ? funds.gasPriceWei : null
  const needed = addingUp
    ? fundsNeeded({
        boxes: numToMint,
        mintPriceWei: priceKnown ? priceInWei : null,
        shippingUsd: shipTo ? calculateShippingUSD(shipTo, numToMint) : null,
        ethPriceUsd,
        gasPriceWei,
      })
    : null
  const shortWei = needed && funds.status === 'ready' ? shortfallWei(needed.totalWei, funds.balanceWei) : BigInt(0)
  const shipToName = SHIPPING_COUNTRIES.find(country => country.code === shipTo)?.name

  // Helper function to convert UserClaim to ContractClaim
  const convertToContractClaims = (claims: UserClaim[]): ContractClaim[] => {
    return claims.map(claim => ({
      nfcId: claim.nfcId.startsWith('0x') ? claim.nfcId as `0x${string}` : `0x${claim.nfcId}` as `0x${string}`,
      birthday: BigInt(claim.birthday),
      tokenUri: claim.tokenUri
    }))
  }

  // Helper function to convert proofs to proper hex format
  const convertToContractProofs = (proofs: string[][]): readonly (readonly `0x${string}`[])[] => {
    return proofs.map(proofArray => 
      proofArray.map(proof => 
        proof.startsWith('0x') ? proof as `0x${string}` : `0x${proof}` as `0x${string}`
      )
    )
  }

  // Reserve one mintable token (and its proof) from the claim service
  const reserve = async () => {
    setIsReserving(true)
    setPlusActive(false)
    setNotice(null)

    try {
      const response = await fetch(CLAIM_API_URL, { signal: AbortSignal.timeout(15000) })
      if (response.status === 429) {
        const limit = await response.json().catch(() => null)
        setNotice({
          kind: 'info',
          text: limit?.error === 'reservation_limit'
            ? 'You have reached the number of boxes that can be reserved at once. Mint or remove some first.'
            : 'Too many requests. Please wait a minute and try again.'
        })
        return
      }
      if (!response.ok) throw new Error(`Claim service returned ${response.status}`)
      const data = await response.json()
      const result = data.result
      const canOpenMint = data.canOpenMint

      if (!Array.isArray(result) || result.length === 0) {
        setNotice({ kind: 'info', text: 'No mystery boxes are available right now. Please check back soon.' })
        return
      }

      if (!canOpenMint) {
        setNotice({ kind: 'error', text: 'That box could not be reserved. Please try again.' })
        return
      }

      const claim = result[0]
      const { proof, nfcId, tokenUri, birthday } = claim
      const reservationToken = typeof claim.reservationToken === 'string' ? claim.reservationToken : undefined
      if (!Array.isArray(proof) || !nfcId || !tokenUri) {
        setNotice({ kind: 'error', text: 'The reservation came back incomplete. Please try again.' })
        return
      }

      setNumToMint(prev => prev + 1)
      setMinActive(true)
      setUserClaims(arr => [...arr, { nfcId, tokenUri, birthday, reservationToken }])
      setProofs(arr => [...arr, proof])

    } catch (error) {
      console.error('Failed to reserve:', error)
      setNotice({ kind: 'error', text: 'Minting is temporarily unavailable: we could not reserve a box. Please try again later.' })
    } finally {
      setIsReserving(false)
      setPlusActive(true)
    }
  }

  // Remove reservation
  const removeReservation = () => {
    if (numToMint > 0) {
      // Hand the box back so someone else can have it. Best effort: an
      // unreleased reservation simply runs out by itself.
      const removed = userClaims[userClaims.length - 1]
      if (removed?.reservationToken && RELEASE_API_URL) {
        fetch(RELEASE_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tokens: [removed.reservationToken] }),
          keepalive: true,
        }).catch(() => {})
      }

      setNumToMint(prev => prev - 1)
      setUserClaims(prev => prev.slice(0, -1))
      setProofs(prev => prev.slice(0, -1))
      
      if (numToMint === 1) {
        setMinActive(false)
      }
    }
  }

  // Mint the reserved boxes in one transaction, then wait for it to confirm
  const handleMintClick = async () => {
    setNotice(null)

    const client = thirdwebClient
    if (!client) {
      setNotice({ kind: 'error', text: WALLET_UNAVAILABLE_MESSAGE })
      return
    }

    if (!account) {
      // The button reads "Connect wallet" in this state: open the connection window.
      if (!openWalletConnect()) setNotice({ kind: 'info', text: 'Please connect your wallet first.' })
      return
    }

    if (numToMint === 0) {
      setNotice({ kind: 'info', text: "Press '+' to reserve at least one mystery box." })
      return
    }

    if (!MERKLE_MINTER_ADDRESS) {
      setNotice({ kind: 'error', text: 'Minting is not configured. Please contact support.' })
      return
    }

    // Never mint with a price we could not read from the contract.
    if (priceInWei <= BigInt(0)) {
      setNotice({ kind: 'error', text: 'The mint price could not be loaded. Please refresh and try again.' })
      return
    }

    // The contract takes exactly the price, so a wallet holding less cannot
    // mint: offer to add funds instead of sending a transaction that fails.
    if (funds.status === 'ready' && funds.balanceWei < priceInWei * BigInt(userClaims.length)) {
      setNotice({ kind: 'info', text: 'Your wallet does not hold enough ETH for this mint yet. Add funds, then press Mint again. Nothing has been charged.' })
      if (walletConfigured) setShowTopUp(true)
      return
    }

    const minter = account.address
    const claimsToMint = userClaims

    let transaction
    try {
      const contract = getContract({
        client,
        chain: ethereum,
        address: MERKLE_MINTER_ADDRESS,
        abi: MERKLE_MINTER_ABI,
      })

      transaction = prepareContractCall({
        contract,
        method: "multiOpenMint",
        params: [minter, convertToContractClaims(claimsToMint), convertToContractProofs(proofs)],
        value: priceInWei * BigInt(claimsToMint.length), // the contract requires the exact amount
      })
    } catch (error) {
      console.error("Error preparing transaction:", error)
      setNotice({ kind: 'error', text: 'We could not prepare the transaction. Please try again.' })
      return
    }

    let mintTxHash: `0x${string}`
    setIsPending(true)
    try {
      mintTxHash = (await sendOnMainnet(wallet, transaction)).transactionHash
    } catch (error) {
      console.error("Transaction failed:", error)
      setNotice({ kind: 'error', text: 'The transaction was not sent. Nothing was charged. Please try again.' })
      return
    } finally {
      setIsPending(false)
    }

    // From here the transaction is on its way: whatever happens next, the
    // mint is recorded first so it can always be claimed.
    const storage = browserStorage()
    const nfts = claimsToMint.map(claim => ({
      nfcId: claim.nfcId,
      tokenUri: claim.tokenUri,
      birthday: claim.birthday
    }))

    // Record the mint now, so shipping can be claimed later even if this
    // tab is closed before the dialog appears.
    recordMint(storage, { mintTxHash, wallet: minter, nfts })

    setNumToMint(0)
    setUserClaims([])
    setProofs([])
    setMinActive(false)
    setIsConfirming(true)
    setNotice({ kind: 'info', text: 'Transaction sent. Waiting for the network to confirm your mint...' })

    try {
      const receipt = await waitForReceipt({ client, chain: ethereum, transactionHash: mintTxHash })

      if (receipt.status !== 'success') {
        removeMint(storage, mintTxHash)
        setNotice({ kind: 'error', text: 'Your mint transaction failed on-chain, so nothing was minted. Please try again.' })
        return
      }

      confirmMint(storage, mintTxHash)
      setMintedNFTs(nfts)
      setNotice(null)
      setShowSuccessModal(true)
      if (onMint) onMint(nfts.length)
    } catch (error) {
      // We could not watch the transaction; it may still confirm. The
      // shipping page re-checks it on-chain.
      console.error('Could not confirm mint transaction:', error)
      setNotice({
        kind: 'info',
        text: 'Your transaction was sent but we could not confirm it yet. Once it confirms, go to My Collection and choose "Claim shipping".'
      })
    } finally {
      setIsConfirming(false)
      refreshFunds()
    }
  }

  // Handle navigation to mysteries section
  const handleViewRewards = () => {
    const element = document.querySelector('#mysteries')
    if (element) {
      element.scrollIntoView({ behavior: scrollBehavior() })
    }
    if (onViewPossibilities) {
      onViewPossibilities()
    }
  }

  // Handle closing modal
  const handleCloseModal = () => {
    setShowSuccessModal(false)
  }
  
  return (
    <>
      {/* Mint Success Modal */}
      <MintSuccessModal
        isOpen={showSuccessModal}
        onClose={handleCloseModal}
        mintedNFTs={mintedNFTs}
      />

      {showTopUp && (
        <TopUpDialog
          amountEth={topUpAmountEth(shortWei)}
          covers={shipTo ? 'your mint, shipping and network fees' : 'your mint and network fees'}
          onClose={() => {
            setShowTopUp(false)
            refreshFunds()
          }}
          onFunded={refreshFunds}
        />
      )}

      <section className="relative bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy overflow-hidden pt-32 lg:pt-40 pb-16 lg:pb-20">
      <HeroBackdrop particles={20} />
      
      <div className="relative z-10 max-w-7xl mx-auto px-6">
        {/* One title, one box, one mint panel. The grid puts them in a single
            column on a phone (title, box, panel) and, on a wide screen, the
            title and panel on the left with the box beside them. */}
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-x-12 lg:gap-y-0 items-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="text-center lg:text-left lg:col-start-1 lg:row-start-1 lg:self-end"
          >
            <h1 className="text-4xl md:text-5xl xl:text-6xl font-black mb-4 tracking-tight text-white leading-tight">
              <span className="block">CryptoKaiju</span>
              <span className="block bg-gradient-to-r from-kaiju-pink-deep to-kaiju-purple-light bg-clip-text text-transparent">
                MYSTERY BOXES
              </span>
            </h1>

            <p className="text-lg text-white/90 mb-0 lg:mb-8 max-w-lg mx-auto lg:mx-0 font-medium">
              4 Designs - 1 Chosen at Random on every mint.
            </p>
          </motion.div>

          <div className="flex justify-center lg:col-start-2 lg:row-start-1 lg:row-span-2">
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              whileHover={{ scale: 1.05 }}
              className="relative"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-kaiju-pink/50 to-kaiju-purple-light/50 rounded-full blur-3xl scale-110 opacity-75 animate-pulse"></div>

              <div className="relative">
                <MysteryBox
                  mysteryDesigns={mysteryDesigns}
                  size="medium"
                  showBreakdown={true}
                  className="!bg-transparent"
                />
              </div>
            </motion.div>
          </div>

          <div className="text-center lg:text-left lg:col-start-1 lg:row-start-2 lg:self-start">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
            >
              {/* Enhanced mint section with reservation system */}
              <div className="space-y-4">
                {/* Wallet Status */}
                {account ? (
                  <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10">
                    <div className="flex items-center justify-between text-sm">
                      <div className="text-white/70">Connected:</div>
                      <div className="text-white font-mono">
                        {account.address.slice(0, 6)}...{account.address.slice(-4)}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-sm mt-1">
                      <div className="text-white/70">Status:</div>
                      <div className="text-green-400 font-semibold">Ready to mint</div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10 text-center">
                    <div className="text-white/70 text-sm" role={walletConfigured ? undefined : 'status'}>
                      {walletConfigured ? 'Connect wallet to mint' : WALLET_UNAVAILABLE_MESSAGE}
                    </div>
                  </div>
                )}

                {/* Main minting interface */}
                <div className="bg-white/10 backdrop-blur-lg rounded-2xl border border-white/20 overflow-hidden">
                  <div className="p-6">
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
                      <div className="text-center sm:text-left">
                        <div className="text-3xl font-black text-white">
                          {isLoadingPrice ? 'Loading...' : priceFormatted}
                        </div>
                        <div className="text-white/60 text-sm">per mystery box</div>
                      </div>
                      <div className="text-center sm:text-right">
                        <div className="text-white/60 text-sm">Discover your</div>
                        <div className="text-xl font-bold text-kaiju-pink-light">Mystery Kaiju</div>
                      </div>
                    </div>

                    {/* Reservation System */}
                    <div className="mb-4">
                      <div className="text-white/70 text-sm mb-2 text-center">Reserved Boxes</div>
                      <div className="flex justify-center items-center gap-4">
                        <motion.button
                          onClick={removeReservation}
                          disabled={!minActive || isPending || isConfirming}
                          aria-label="Remove one reserved box"
                          className="w-10 h-10 rounded-full bg-red-500/80 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-red-600/80 transition-colors"
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                        >
                          -
                        </motion.button>
                        
                        <div className="w-16 h-16 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
                          <span className="text-2xl font-bold text-white">{numToMint}</span>
                        </div>
                        
                        <motion.button
                          onClick={reserve}
                          disabled={!plusActive || isPending || isReserving || isConfirming || !priceKnown}
                          aria-label="Reserve one more box"
                          className="w-10 h-10 rounded-full bg-kaiju-pink text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed hover:bg-kaiju-red transition-colors flex items-center justify-center"
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                        >
                          {isReserving ? (
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          ) : (
                            '+'
                          )}
                        </motion.button>
                      </div>
                      <p className="text-white/60 text-xs text-center mt-2">
                        Click + to reserve available mystery boxes
                      </p>
                    </div>

                    {/* What this mint needs: destination, totals, and a way to add funds */}
                    {numToMint > 0 && (
                      <div className="mb-4 space-y-3">
                        {account && (
                          <div>
                            <label htmlFor="mint-ship-to" className="block text-white/70 text-sm mb-1">
                              Where should we send {numToMint > 1 ? 'the toys' : 'the toy'}?
                            </label>
                            <select
                              id="mint-ship-to"
                              value={shipTo ?? ''}
                              onChange={event => chooseShipTo(event.target.value)}
                              disabled={isPending || isConfirming}
                              className="w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-white disabled:opacity-60"
                            >
                              <option value="" className="text-black">Decide later</option>
                              {SHIPPING_COUNTRIES.map(country => (
                                <option key={country.code} value={country.code} className="text-black">
                                  {country.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {account ? (
                          <FundsPanel
                            needed={needed}
                            funds={funds}
                            ethPriceUsd={ethPriceUsd}
                            mintLabel={`${numToMint} mystery box${numToMint > 1 ? 'es' : ''}`}
                            mintWei={priceKnown ? priceInWei * BigInt(numToMint) : null}
                            shippingLabel={shipToName ? `Shipping to ${shipToName}` : undefined}
                            shippingNote={
                              shipTo
                                ? 'Shipping is paid in a second step, straight after the mint, when you enter your address.'
                                : 'Shipping is not included. Choose a destination to count it in, so one top-up covers both.'
                            }
                            canTopUp={walletConfigured}
                            onTopUp={() => setShowTopUp(true)}
                            onRefresh={refreshFunds}
                          />
                        ) : (
                          <div className="bg-white/5 rounded-xl p-4">
                            <div className="flex justify-between text-sm">
                              <span className="text-white/70">Total Cost:</span>
                              <span className="text-white font-semibold">
                                {priceKnown ? `${totalMintCost.toFixed(3)} ETH` : 'Unavailable'}
                              </span>
                            </div>
                            <div className="flex justify-between text-xs mt-1">
                              <span className="text-white/50">Reserved NFTs:</span>
                              <span className="text-white/70">{userClaims.length}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {notice && (
                      <div
                        role={notice.kind === 'error' ? 'alert' : 'status'}
                        className={`rounded-xl p-3 mb-4 text-sm border ${
                          notice.kind === 'error'
                            ? 'bg-red-500/10 border-red-500/30 text-red-200'
                            : 'bg-blue-500/10 border-blue-500/30 text-blue-100'
                        }`}
                      >
                        {notice.text}
                      </div>
                    )}

                    {/* Main mint button */}
                    <motion.button 
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={handleMintClick}
                      disabled={!walletConfigured || isPending || isConfirming || !priceKnown || (!!account && numToMint === 0)}
                      className="w-full bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-black text-xl py-4 px-8 rounded-xl shadow-2xl border-2 border-kaiju-pink/50 hover:shadow-kaiju-pink/25 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isPending 
                        ? '⏳ MINTING...' 
                        : isConfirming
                        ? '⏳ CONFIRMING...'
                        : priceUnavailable || !walletConfigured
                        ? 'MINTING UNAVAILABLE'
                        : isLoadingPrice
                        ? 'LOADING PRICE...'
                        : !account
                        ? 'CONNECT WALLET TO MINT'
                        : numToMint === 0
                        ? 'PRESS + TO ADD A BOX'
                        : `⚡ MINT ${numToMint} MYSTERY BOX${numToMint > 1 ? 'ES' : ''}`
                      }
                    </motion.button>

                    {priceUnavailable && (
                      <div role="status" className="text-center text-yellow-300 text-sm mt-2">
                        The mint price could not be read from the blockchain, so minting is paused.{' '}
                        <button
                          type="button"
                          onClick={handleRetryPrice}
                          disabled={isRetryingPrice}
                          className="underline font-semibold hover:text-white disabled:opacity-60"
                        >
                          {isRetryingPrice ? 'Checking…' : 'Try again'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Secondary action */}
              <motion.button 
                onClick={handleViewRewards}
                className="mt-4 text-white/80 hover:text-white text-sm underline transition-colors"
                whileHover={{ scale: 1.05 }}
              >
                View all possible rewards →
              </motion.button>
            </motion.div>
          </div>
          
        </div>
        
        {/* Bottom urgency bar - Updated with blockchain data */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1 }}
          className="mt-8 text-center"
        >
          <div className="inline-flex items-center gap-2 bg-white/5 backdrop-blur-sm rounded-full px-6 py-3 border border-white/10">
            <div className="flex items-center gap-1">
              {[...Array(5)].map((_, i) => (
                <motion.div
                  key={i}
                  className="w-1.5 h-1.5 bg-kaiju-pink rounded-full"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1.5, repeat: loopForever(), delay: i * 0.2 }}
                />
              ))}
            </div>
            <span className="text-white/80 text-sm font-medium">
              {isLoadingSupply
                ? "Loading minted count..."
                : totalSupply !== null
                ? `${totalSupply.toLocaleString()} Kaiju minted • Reserve before they're gone`
                : "Reserve before they're gone"
              }
            </span>
          </div>
        </motion.div>
      </div>
    </section>
    </>
  )
}