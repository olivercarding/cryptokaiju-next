// src/app/my-kaiju/page.tsx – OPTIMIZED WITH SIMPLIFIED CARDS
'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search,
  Wallet,
  Package,
  ExternalLink,
  Sparkles,
  Zap,
  Database,
  ArrowLeft,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import Header from '@/components/layout/Header'
import SharedConnectButton from '@/components/shared/SharedConnectButton'
import { useActiveAccount, useActiveWalletConnectionStatus } from 'thirdweb/react'
import { walletConfigured } from '@/lib/walletConfig'
import {
  useBlockchainKaijuSearch,
} from '@/lib/hooks/useBlockchainCryptoKaiju'
import BlockchainCryptoKaijuService, {
  type KaijuNFT,
} from '@/lib/services/BlockchainCryptoKaijuService'
import { browserStorage, getOpenClaims } from '@/lib/shippingClaims'
import { ErrorHandler, ErrorType } from '@/lib/utils/errorHandling'
import { ipfsProxyPath } from '@/lib/ipfsUrl'
import { loopForever } from '@/lib/motion'

/* ------------------------------------------------------------------ */
/* ---------------------  SIMPLIFIED KAIJU CARD  ------------------- */
/* ------------------------------------------------------------------ */
const SimplifiedKaijuCard = ({ kaiju, index }: { kaiju: KaijuNFT; index: number }) => {
  const [imgErr, setImgErr] = useState(false)

  const getSrc = () => {
    if (imgErr) return '/images/placeholder-kaiju.png'
    const raw = kaiju.ipfsData?.image
    if (!raw) return '/images/placeholder-kaiju.png'
    return ipfsProxyPath(raw) ?? (/^https:\/\//i.test(raw) ? raw : '/images/placeholder-kaiju.png')
  }

  // The token's own description, shortened; nothing is shown when it has none.
  const description = kaiju.ipfsData?.description || ''
  const truncatedDescription = description.length > 100 ? description.substring(0, 100) + '...' : description

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.05 }}
      whileHover={{ y: -4, scale: 1.02 }}
      className="group relative"
    >
      {/* WHOLE CARD IS CLICKABLE */}
      <Link href={`/kaiju/${kaiju.tokenId}`} className="block">
        <div className="bg-white rounded-xl p-4 shadow-lg border border-gray-200 hover:border-kaiju-pink/50 hover:shadow-xl transition-all duration-300 cursor-pointer">
          
          {/* Simple badges */}
          <div className="flex justify-between items-start mb-3">
            <div className="bg-green-700 text-white px-2 py-1 rounded-full text-xs font-bold flex items-center gap-1">
              <Database className="w-3 h-3" aria-hidden="true" />
              ON-CHAIN
            </div>
            <div className="bg-kaiju-pink text-white px-2 py-1 rounded-full text-sm font-bold">
              #{kaiju.tokenId}
            </div>
          </div>

          {/* Image */}
          <div className="relative h-48 mb-4 rounded-lg overflow-hidden bg-gradient-to-br from-gray-50 to-gray-100">
            <Image
              src={getSrc()}
              alt={kaiju.ipfsData?.name || `Kaiju #${kaiju.tokenId}`}
              fill
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
              className="object-contain p-3 group-hover:scale-105 transition-transform duration-300"
              onError={() => setImgErr(true)}
            />
            
            {/* Hover overlay */}
            <div className="absolute inset-0 bg-kaiju-pink/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
              <div className="text-kaiju-pink font-bold text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                View Details
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Simplified info */}
          <div>
            <h3 className="text-lg font-bold text-kaiju-navy mb-2 group-hover:text-kaiju-pink transition-colors">
              {kaiju.ipfsData?.name || `Kaiju #${kaiju.tokenId}`}
            </h3>
            
            {truncatedDescription && (
              <p className="text-gray-600 text-sm mb-3 leading-relaxed">
                {truncatedDescription}
              </p>
            )}

            {/* Room for the OpenSea link, which sits outside this link (see below). */}
            <div className="h-9" aria-hidden="true" />
          </div>
        </div>
      </Link>

      {/* Its own link, beside the card's link rather than inside it. Shown on
          hover or keyboard focus, and always on touch screens. */}
      <a
        href={`https://opensea.io/assets/ethereum/0x102c527714ab7e652630cac7a30abb482b041fd0/${kaiju.tokenId}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`View Kaiju #${kaiju.tokenId} on OpenSea (opens in a new tab)`}
        className="absolute bottom-4 right-4 bg-gray-100 hover:bg-gray-200 text-gray-700 p-2.5 rounded-lg transition-opacity opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <ExternalLink className="w-4 h-4" aria-hidden="true" />
      </a>
    </motion.div>
  )
}

/* --------------------- search wrapper --------------------- */
const SearchSection = ({ connected }: { connected: boolean }) => {
  const { results, isLoading, error, search, clear, retry, hasQuery } = useBlockchainKaijuSearch()
  const [q, setQ] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    q.trim() ? search(q.trim()) : clear()
  }

  if (!connected) return null

  return (
    <div className="mb-8">
      <form onSubmit={submit} className="relative max-w-md mx-auto mb-6">
        <input
          type="search"
          name="q"
          aria-label="Search by Token ID or NFC ID"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by Token ID or NFC ID..."
          className="w-full bg-white border-2 border-gray-200 rounded-xl px-4 py-3 pr-12 focus:border-kaiju-pink focus:outline-none font-medium"
        />
        <button
          type="submit"
          disabled={isLoading}
          aria-label={isLoading ? 'Searching' : 'Search'}
          className="absolute right-2 top-1/2 -translate-y-1/2 bg-kaiju-pink text-white p-2 rounded-lg hover:bg-kaiju-red transition-colors disabled:opacity-50"
        >
          {isLoading ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <Search className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </form>

      <AnimatePresence>
        {hasQuery && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-white rounded-xl border-2 border-gray-200 p-4"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-kaiju-navy flex items-center gap-2">
                <Zap className="w-4 h-4" />
                Blockchain Search Results
              </h3>
              <button onClick={clear} className="text-gray-500 hover:text-kaiju-pink text-sm font-medium">
                Clear
              </button>
            </div>

            {results.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {results.slice(0, 6).map((k, i) => (
                  <SimplifiedKaijuCard key={k.nft.tokenId} kaiju={k.nft} index={i} />
                ))}
              </div>
            ) : isLoading ? (
              <div className="text-center py-8 text-gray-500">Searching the blockchain…</div>
            ) : error && error.type !== ErrorType.NOT_FOUND ? (
              <div className="text-center py-8 text-gray-600">
                {error.type === ErrorType.VALIDATION
                  ? 'Enter a Token ID (a number) or an NFC ID (letters and digits).'
                  : 'We could not check the blockchain just now, so we cannot say whether this Kaiju exists.'}
                {error.retryable && (
                  <button onClick={retry} className="block mx-auto mt-3 text-kaiju-pink font-bold hover:underline">
                    Try again
                  </button>
                )}
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">Sorry, no Kaiju found matching your search.</div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* --------------------- manual fetch hook --------------------- */
function useManualKaijuFetch() {
  const [kaijus, setKaijus] = useState<KaijuNFT[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The wallet whose answer (a list or an error) is on screen. Until it is the
  // connected wallet the page shows "loading", never "no Kaiju found".
  const [answeredFor, setAnsweredFor] = useState<string | null>(null)
  // Only the latest request may change what is shown (the wallet can change mid-load).
  const latest = useRef(0)

  const fetchKaijus = async (addr: string) => {
    const run = ++latest.current
    setLoading(true)
    setError(null)
    try {
      const data = await BlockchainCryptoKaijuService.getTokensForAddress(addr)
      if (latest.current === run) setKaijus(data)
    } catch (e) {
      if (latest.current !== run) return
      setError(ErrorHandler.normalize(e).userMessage)
      setKaijus([])
    } finally {
      if (latest.current === run) {
        setAnsweredFor(addr)
        setLoading(false)
      }
    }
  }

  const clear = () => {
    latest.current++
    setKaijus([])
    setError(null)
    setLoading(false)
    setAnsweredFor(null)
  }

  return { kaijus, loading, error, answeredFor, fetchKaijus, clear }
}

/* ------------------------------------------------------------------ */
/* -------------------------  page component ------------------------ */
/* ------------------------------------------------------------------ */
export default function MyKaijuPage() {
  const account = useActiveAccount()
  const connected = !!account?.address
  // True while a wallet connected on an earlier visit is being restored.
  const reconnecting = useActiveWalletConnectionStatus() === 'connecting' && !connected

  const { kaijus, loading: fetching, error, answeredFor, fetchKaijus, clear } = useManualKaijuFetch()
  const loading = fetching || (connected && answeredFor !== account?.address)

  useEffect(() => {
    if (connected && account?.address) fetchKaijus(account.address)
    else clear()
  }, [connected, account?.address])

  // Kaiju minted in this browser that still need shipping details.
  const [unclaimedCount, setUnclaimedCount] = useState(0)
  useEffect(() => {
    if (!account?.address) {
      setUnclaimedCount(0)
      return
    }
    const claims = getOpenClaims(browserStorage(), account.address)
    setUnclaimedCount(claims.reduce((total, claim) => total + claim.nfts.length, 0))
  }, [account?.address])

  return (
    <>
      <Header />

      <main id="main-content" tabIndex={-1} className="text-kaiju-navy overflow-x-hidden">
        {/* HERO SECTION - CONSISTENT WITH SITE DESIGN */}
        <section className="relative bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy overflow-hidden pt-32 lg:pt-40 pb-16 lg:pb-20">
          {/* Animated background elements */}
          <div className="absolute inset-0">
            <motion.div 
              className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_20%_50%,theme(colors.kaiju-pink/20)_0%,transparent_50%)]"
              animate={{ 
                scale: [1, 1.2, 1],
                opacity: [0.3, 0.6, 0.3]
              }}
              transition={{ duration: 8, repeat: loopForever() }}
            />
            <motion.div 
              className="absolute top-0 right-0 w-full h-full bg-[radial-gradient(circle_at_80%_30%,theme(colors.kaiju-purple-light/30)_0%,transparent_50%)]"
              animate={{ 
                scale: [1.2, 1, 1.2],
                opacity: [0.4, 0.2, 0.4]
              }}
              transition={{ duration: 10, repeat: loopForever(), delay: 2 }}
            />
          </div>

          {/* Floating particles */}
          {[...Array(15)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 bg-kaiju-pink rounded-full opacity-60"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
              }}
              animate={{
                y: [0, -100, 0],
                opacity: [0, 1, 0],
                scale: [0, 1, 0]
              }}
              transition={{
                duration: Math.random() * 3 + 2,
                repeat: loopForever(),
                delay: Math.random() * 2,
              }}
            />
          ))}
          
          <div className="relative z-10 max-w-7xl mx-auto px-6">
            {/* Back Navigation */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="mb-8"
            >
              <Link 
                href="/kaijudex"
                className="inline-flex items-center gap-2 text-white hover:text-kaiju-pink-light transition-colors font-mono"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Kaijudex
              </Link>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="text-center"
            >
              <div className="flex items-center justify-center gap-3 mb-6">
                <Wallet className="w-8 h-8 text-kaiju-pink-light" />
                <h1 className="text-4xl md:text-5xl font-black text-white">
                  My Kaiju Collection
                </h1>
              </div>
              <p className="text-xl text-white/90 max-w-3xl mx-auto">
                {connected
                  ? "Your verified CryptoKaiju NFTs directly from the blockchain"
                  : !walletConfigured
                  ? "Collections cannot be shown right now"
                  : "Connect your wallet to view and manage your CryptoKaiju collection"
                }
              </p>
            </motion.div>

            {/* wallet prompt for non-connected users */}
            {!connected && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.5 }}
                className="mt-12 max-w-md mx-auto"
              >
                <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-8 border border-white/20">
                  <Database className="w-16 h-16 text-kaiju-pink-light mx-auto mb-4" />
                  {walletConfigured ? (
                    <>
                      <div role="status">
                        <h2 className="text-xl font-bold text-white mb-4 text-center">
                          {reconnecting ? 'Reconnecting your wallet…' : 'Connect Your Wallet'}
                        </h2>
                      </div>
                      <p className="text-white/80 mb-6 text-center">
                        Connect your Ethereum wallet to view and manage your CryptoKaiju collection with instant blockchain verification.
                      </p>
                      <div className="flex justify-center">
                        <SharedConnectButton variant="header" label="Connect Wallet" />
                      </div>
                    </>
                  ) : (
                    <>
                      <h2 className="text-xl font-bold text-white mb-4 text-center">Wallet connection is unavailable</h2>
                      <p className="text-white/80 mb-6 text-center">
                        A wallet cannot be connected right now, so your collection cannot be listed. You can still look up any Kaiju by its token ID or NFC ID.
                      </p>
                      <div className="flex justify-center">
                        <Link href="/nft/" className="inline-flex items-center bg-white text-kaiju-navy font-bold px-6 py-3 rounded-xl hover:bg-gray-100 transition-colors">
                          Look up a Kaiju
                        </Link>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </div>
        </section>

        {/* MAIN CONTENT SECTION - LIGHT BACKGROUND LIKE OTHER PAGES */}
        <section className="bg-gradient-to-br from-kaiju-light-pink to-white py-20 px-6">
          <div className="max-w-7xl mx-auto">
            <SearchSection connected={connected} />

            {connected && (
              <div
                className={`mb-10 rounded-2xl p-6 border flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${
                  unclaimedCount > 0 ? 'bg-kaiju-pink/10 border-kaiju-pink/40' : 'bg-white border-gray-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Package className="w-6 h-6 text-kaiju-pink flex-shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-bold text-kaiju-navy">
                      {unclaimedCount > 0
                        ? `${unclaimedCount} Kaiju waiting for shipping details`
                        : 'Minted a Kaiju and not claimed the collectible yet?'}
                    </h2>
                    <p className="text-gray-600 text-sm">
                      Enter your address and pay shipping to receive your physical collectible.
                    </p>
                  </div>
                </div>
                <Link
                  href="/success"
                  className="inline-flex items-center justify-center bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold px-6 py-3 rounded-xl whitespace-nowrap"
                >
                  Claim shipping
                </Link>
              </div>
            )}

            {!connected ? null : loading ? (
              <div className="text-center py-20" role="status">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 2, repeat: loopForever(), ease: 'linear' }}
                  className="w-16 h-16 border-4 border-kaiju-pink border-t-transparent rounded-full mx-auto mb-4"
                />
                <div className="text-kaiju-navy text-xl font-bold">Loading from blockchain…</div>
                <div className="text-gray-600 mt-2">Reading your Kaiju from the CryptoKaiju contract</div>
              </div>
            ) : error ? (
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-20" role="alert">
                <AlertTriangle className="w-24 h-24 text-red-400 mx-auto mb-6" />
                <h2 className="text-2xl font-bold text-red-600 mb-4">We could not load your collection</h2>
                <div className="text-gray-600 mb-6 max-w-md mx-auto">{error}</div>
                {account?.address && (
                  <button
                    onClick={() => fetchKaijus(account.address)}
                    className="bg-kaiju-pink text-white font-bold px-6 py-3 rounded-xl hover:bg-kaiju-red transition-colors"
                  >
                    Try again
                  </button>
                )}
              </motion.div>
            ) : kaijus.length === 0 ? (
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-20">
                <Package className="w-24 h-24 text-gray-300 mx-auto mb-6" />
                <h2 className="text-2xl font-bold text-kaiju-navy mb-4">No Kaiju Found</h2>
                <p className="text-gray-600 mb-8 max-w-md mx-auto">
                  You do not own any CryptoKaiju NFTs yet. Visit our marketplace to start your collection!
                </p>
                <Link
                  href="/#hero"
                  className="bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold px-8 py-3 rounded-xl hover:shadow-lg transition-all duration-300"
                >
                  Mint Your First Kaiju
                </Link>
              </motion.div>
            ) : (
              <>
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-8">
                  <h2 className="text-2xl font-bold text-kaiju-navy mb-2">
                    🎉 Found {kaijus.length} CryptoKaiju NFT{kaijus.length === 1 ? '' : 's'}!
                  </h2>
                  <p className="text-gray-600">Your collection verified directly from the Ethereum blockchain</p>
                  <p className="text-gray-500 text-sm mt-1">✨ Optimized for fast loading • Click any card to view details</p>
                </motion.div>
                
                {/* OPTIMIZED GRID WITH SIMPLIFIED CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
                  {kaijus.map((k, i) => (
                    <SimplifiedKaijuCard key={k.tokenId} kaiju={k} index={i} />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

      </main>
    </>
  )
}