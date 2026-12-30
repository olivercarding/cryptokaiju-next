// src/app/nft/page.tsx - SIMPLE BATCH LINK FIX
'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, ArrowLeft, ExternalLink, Calendar, User, Hash, Share2, Sparkles, Database, Zap, AlertCircle, Package, Eye } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import Header from '@/components/layout/Header'
import { useBlockchainNFTSearch } from '@/lib/hooks/useBlockchainCryptoKaiju'
import { useShare } from '@/lib/hooks/useShare'
import type { KaijuNFT, OpenSeaAsset } from '@/lib/services/BlockchainCryptoKaijuService'
import { ErrorType } from '@/lib/utils/errorHandling'
import { ipfsProxyPath } from '@/lib/ipfsUrl'
import { loopForever } from '@/lib/motion'

// Simple batch name to slug conversion (same as in details page)
const batchNameToSlug = (batchName: string): string => {
  if (!batchName) return ''
  
  // Common batch mappings
  const mappings: Record<string, string> = {
    'Halloween Celebration': 'halloween-celebration',
    'Spooky Halloween Special': 'spooky',
    'Genesis Kaiju': 'genesis',
    'Genesis': 'genesis',
    'Mr. Wasabi': 'mr-wasabi',
    'Mr Wasabi': 'mr-wasabi',
    'Dogejira': 'dogejira',
    'CryptoKitty': 'cryptokitty',
    'CryptoKitties': 'cryptokitty',
    'Sushi': 'sushi',
    'SushiSwap': 'sushi',
    'Pretty Fine Plushies': 'pretty-fine-plushies',
    'Jaiantokoin': 'jaiantokoin',
    'URI': 'uri',
    'Spangle': 'spangle',
  }
  
  if (mappings[batchName]) {
    return mappings[batchName]
  }
  
  // Convert to slug format
  return batchName
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

// Simple batch page existence check
const batchPageExists = (batchName: string): boolean => {
  if (!batchName) return false
  
  const knownBatches = [
    'Halloween Celebration',
    'Spooky Halloween Special', 
    'Genesis Kaiju',
    'Genesis',
    'Mr. Wasabi',
    'Mr Wasabi',
    'Dogejira',
    'CryptoKitty',
    'CryptoKitties',
    'Sushi',
    'SushiSwap',
    'Pretty Fine Plushies',
    'Jaiantokoin',
    'URI',
    'Spangle'
  ]
  
  return knownBatches.includes(batchName)
}

// FIXED: Enhanced Image Component with proper fallback handling
const KaijuImage = ({ 
  nft, 
  openSeaData,
  onError 
}: { 
  nft: KaijuNFT
  openSeaData?: OpenSeaAsset | null
  onError?: () => void
}) => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0)

  // The artwork named by the token's own metadata comes first; OpenSea's copy
  // is only a fallback for when that file cannot be loaded.
  const getImageSources = (): string[] => {
    const sources: string[] = []
    const artwork = ipfsProxyPath(nft?.ipfsData?.image)
    if (artwork) sources.push(artwork)
    else if (nft?.ipfsData?.image && /^https:\/\//i.test(nft.ipfsData.image)) sources.push(nft.ipfsData.image)

    for (const url of [openSeaData?.display_image_url, openSeaData?.image_url]) {
      if (url && !sources.includes(url)) sources.push(url)
    }

    sources.push('/images/placeholder-kaiju.png')
    return sources
  }

  const imageSources = getImageSources()
  const currentSrc = imageSources[currentImageIndex] || '/images/placeholder-kaiju.png'

  const handleImageError = () => {
    if (currentImageIndex < imageSources.length - 1) {
      setCurrentImageIndex(prev => prev + 1)
    } else {
      onError?.()
    }
  }

  return (
    <>
      <Image
        src={currentSrc}
        alt={nft?.ipfsData?.name || `Kaiju #${nft?.tokenId}`}
        fill
        sizes="(min-width: 1024px) 480px, 100vw"
        className="object-contain p-6"
        onError={handleImageError}
        priority
      />
    </>
  )
}

const NFTDisplayCard = ({ 
  nft, 
  openSeaData,
  onShare,
  shareNotice,
}: { 
  nft: KaijuNFT
  openSeaData?: OpenSeaAsset | null
  onShare: () => void
  shareNotice?: string | null
}) => {
  const formatDate = (timestamp: number): string => {
    return new Date(timestamp * 1000).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  // Get the display name with fallback priority
  const getDisplayName = (): string => {
    if (nft?.ipfsData?.name) return nft.ipfsData.name
    if (openSeaData?.name) return openSeaData.name
    return `CryptoKaiju #${nft.tokenId}`
  }

  // The description as written in the token's metadata; nothing is shown when there is none.
  const description = nft?.ipfsData?.description || openSeaData?.description || ''

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
      className="bg-white rounded-2xl p-8 shadow-xl border-2 border-gray-100 max-w-4xl mx-auto"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* NFT Image */}
        <div className="relative">
          <div className="relative h-80 lg:h-96 bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl overflow-hidden">
            <KaijuImage 
              nft={nft} 
              openSeaData={openSeaData}
            />
            
            {/* Blockchain badge */}
            <div className="absolute top-4 left-4 bg-green-500/90 backdrop-blur-sm text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
              <Zap className="w-3 h-3" />
              ON-CHAIN
            </div>
            
            {/* Data source indicators */}
            <div className="absolute top-4 right-4 flex flex-col gap-1">
              {nft?.ipfsData && (
                <div className="bg-blue-500/90 backdrop-blur-sm text-white px-2 py-1 rounded text-xs font-bold">
                  IPFS ✓
                </div>
              )}
              {openSeaData && (
                <div className="bg-purple-500/90 backdrop-blur-sm text-white px-2 py-1 rounded text-xs font-bold">
                  OPENSEA ✓
                </div>
              )}
            </div>
            
            {/* Floating action buttons */}
            <div className="absolute bottom-4 right-4 flex items-center gap-2">
              {shareNotice && (
                <span role="status" className="bg-black/70 text-white text-xs px-3 py-1.5 rounded-full">
                  {shareNotice}
                </span>
              )}
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={onShare}
                type="button"
                aria-label="Share this Kaiju"
                className="w-10 h-10 bg-white/90 backdrop-blur-sm border border-gray-200 rounded-full flex items-center justify-center text-gray-600 hover:text-kaiju-pink transition-colors shadow-lg"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </motion.button>
              <motion.a
                href={`https://opensea.io/assets/ethereum/0x102c527714ab7e652630cac7a30abb482b041fd0/${nft?.tokenId}`}
                target="_blank"
                rel="noopener noreferrer"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                aria-label="View this Kaiju on OpenSea (opens in a new tab)"
                className="w-10 h-10 bg-white/90 backdrop-blur-sm border border-gray-200 rounded-full flex items-center justify-center text-gray-600 hover:text-blue-600 transition-colors shadow-lg"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </motion.a>
            </div>
          </div>
        </div>

        {/* NFT Info */}
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-4 mb-4 flex-wrap">
              <span className="text-kaiju-pink font-mono text-lg font-bold">#{nft.tokenId}</span>
              {nft?.nfcId && (
                <div className="flex flex-col gap-1">
                  <span className="text-gray-700 font-mono text-sm bg-gray-100 px-2 py-1 rounded">
                    NFC: {nft.nfcId}
                  </span>
                </div>
              )}
            </div>
            
            {/* The page's own title is the h1; a result is a section of it. */}
            <h2 className="text-3xl font-black text-kaiju-navy mb-2">
              {getDisplayName()}
            </h2>
            <p className="text-lg text-kaiju-pink font-medium flex items-center gap-2">
              <Database className="w-4 h-4" />
              Blockchain-Verified NFT
            </p>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-gray-50 rounded-lg p-4">
              <div className="flex items-center gap-2 text-gray-600 text-sm font-medium mb-1">
                <User className="w-4 h-4" />
                OWNER
              </div>
              <div className="text-kaiju-navy font-bold text-sm">
                {nft?.owner ? `${nft.owner.slice(0, 6)}...${nft.owner.slice(-4)}` : 'Unknown'}
              </div>
            </div>

            {/* UPDATED: Simple batch linking */}
            {nft?.batch && (
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex items-center gap-2 text-gray-600 text-sm font-medium mb-1">
                  <Package className="w-4 h-4" />
                  BATCH
                </div>
                <div className="text-kaiju-pink font-bold text-sm">
                  {batchPageExists(nft.batch) ? (
                    <Link 
                      href={`/kaijudex/${batchNameToSlug(nft.batch)}`}
                      className="hover:text-kaiju-red transition-colors underline decoration-dotted underline-offset-2"
                      title={`View ${nft.batch} collection page`}
                    >
                      {nft.batch}
                    </Link>
                  ) : (
                    nft.batch
                  )}
                </div>
              </div>
            )}
            
            {nft?.birthDate && (
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex items-center gap-2 text-gray-600 text-sm font-medium mb-1">
                  <Calendar className="w-4 h-4" />
                  BIRTH DATE
                </div>
                <div className="text-kaiju-navy font-bold text-sm">
                  {formatDate(nft.birthDate)}
                </div>
              </div>
            )}
          </div>

          {/* Description */}
          {description && (
            <div className="bg-kaiju-light-pink rounded-lg p-4">
              <h3 className="font-bold text-kaiju-navy mb-2">Description</h3>
              <p className="text-kaiju-navy/80 text-sm leading-relaxed">
                {description}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            {/* View Details Button - Main CTA */}
            <Link
              href={`/kaiju/${nft?.tokenId}`}
              className="flex-1 bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold py-3 px-4 rounded-xl transition-colors text-center flex items-center justify-center gap-2 hover:shadow-lg"
            >
              <Eye className="w-4 h-4" />
              View Full Details
            </Link>
            
            <a
              href={`https://opensea.io/assets/ethereum/0x102c527714ab7e652630cac7a30abb482b041fd0/${nft?.tokenId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl transition-colors text-center flex items-center justify-center gap-2"
            >
              View on OpenSea
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          {/* Data Quality Info */}
          {!nft?.ipfsData && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-yellow-800 mb-1">Some details could not be loaded</h3>
                  <div className="text-sm text-yellow-700">
                    This Kaiju exists on the blockchain, but its name, artwork and traits could not be loaded just now. Please try again shortly.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}

const SearchForm = ({ onSearch, isLoading }: { onSearch: (query: string) => void; isLoading: boolean }) => {
  const [query, setQuery] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (query.trim()) {
      onSearch(query.trim())
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6 }}
      className="bg-white rounded-2xl p-8 shadow-xl border-2 border-gray-100 max-w-2xl mx-auto"
    >
      <div className="text-center mb-6">
        <div className="flex items-center justify-center gap-3 mb-4">
          <Database className="w-8 h-8 text-kaiju-pink" />
          <h2 className="text-2xl font-bold text-kaiju-navy">NFT Lookup</h2>
        </div>
        <p className="text-gray-600">
          Find your CryptoKaiju with direct blockchain access
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <label htmlFor="kaiju-lookup" className="sr-only">Token ID or NFC ID</label>
          <input
            id="kaiju-lookup"
            name="q"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter Token ID (e.g., 1600) or NFC ID (e.g., 042C0A8A9F6580)"
            className="w-full bg-gray-50 border-2 border-gray-200 rounded-xl px-4 py-4 pr-12 focus:border-kaiju-pink focus:outline-none font-medium text-lg"
            disabled={isLoading}
          />
          <Search aria-hidden="true" className="absolute right-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
        </div>
        
        <button
          type="submit"
          disabled={!query.trim() || isLoading}
          className="w-full bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold py-4 px-6 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isLoading ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Searching Blockchain...
            </>
          ) : (
            <>
              <Zap className="w-5 h-5" />
              Search Blockchain
            </>
          )}
        </button>
      </form>
    </motion.div>
  )
}

export default function NFTLookupPage() {
  const { results, isLoading, error, search, clear, retry, query: searchedFor } = useBlockchainNFTSearch()
  const [searchQuery, setSearchQuery] = useState('')
  const [hasSearched, setHasSearched] = useState(false)

  // Get the first result with both nft and openSeaData
  const searchResult = results.length > 0 ? results[0] : null
  const nft = searchResult?.nft || null
  const openSeaData = searchResult?.openSeaData || null

  // The search is part of the address (/nft/?q=1600), so a result can be
  // bookmarked, shared and reached from a search engine's search box.
  const writeQueryToAddress = (query: string | null) => {
    const url = new URL(window.location.href)
    if (query) url.searchParams.set('q', query)
    else url.searchParams.delete('q')
    window.history.replaceState(window.history.state, '', url)
  }

  const handleSearch = (query: string) => {
    const trimmed = query.trim()
    setSearchQuery(trimmed)
    setHasSearched(true)
    writeQueryToAddress(trimmed || null)
    search(trimmed)
  }

  const handleReset = () => {
    setSearchQuery('')
    setHasSearched(false)
    writeQueryToAddress(null)
    clear()
  }

  // Arriving with ?q=... runs that search straight away.
  const startedFromAddress = useRef(false)
  useEffect(() => {
    if (startedFromAddress.current) return
    startedFromAddress.current = true
    const query = new URLSearchParams(window.location.search).get('q')?.trim()
    if (!query) return
    setSearchQuery(query.slice(0, 80))
    setHasSearched(true)
    search(query.slice(0, 80))
  }, [search])

  const { share, notice: shareNotice } = useShare()
  // Share the Kaiju's own page: it has the name and artwork in its preview.
  const handleShare = () => {
    if (!nft) return
    return share({
      title: `${nft.ipfsData?.name || `Kaiju #${nft.tokenId}`} | CryptoKaiju`,
      text: `Check out this CryptoKaiju NFT: ${nft.ipfsData?.name || `#${nft.tokenId}`}`,
      url: `/kaiju/${nft.tokenId}/`,
    })
  }

  return (
    <>
      <Header />
      
      <main id="main-content" tabIndex={-1} className="text-kaiju-navy overflow-x-hidden">
        {/* Dark Hero Section */}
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
              className="text-center mb-12"
            >
              <div className="flex items-center justify-center gap-3 mb-4">
                <Zap className="w-8 h-8 text-kaiju-pink-light" />
                <h1 className="text-4xl md:text-5xl font-black text-white">
                  NFT Lookup
                </h1>
              </div>
              <p className="text-lg text-white/90 max-w-2xl mx-auto">
                Find your CryptoKaiju NFT with direct blockchain search
              </p>
            </motion.div>
          </div>
        </section>

        {/* Light Content Section */}
        <section className="bg-gradient-to-br from-kaiju-light-pink to-white py-20 px-6">
          <div className="max-w-7xl mx-auto">
            {!hasSearched || (!nft && !isLoading && !error) ? (
              <SearchForm onSearch={handleSearch} isLoading={isLoading} />
            ) : (
              <div className="space-y-8">
                {/* Search Again Bar */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-xl p-4 shadow-lg border border-gray-200 max-w-2xl mx-auto"
                >
                  <form className="flex gap-3" onSubmit={(e) => { e.preventDefault(); handleSearch(searchQuery) }}>
                    <label htmlFor="kaiju-lookup-again" className="sr-only">Token ID or NFC ID</label>
                    <input
                      id="kaiju-lookup-again"
                      name="q"
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Enter Token ID or NFC ID"
                      className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 focus:border-kaiju-pink focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="bg-kaiju-pink hover:bg-kaiju-red text-white font-bold px-6 py-2 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
                    >
                      {isLoading ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Zap className="w-4 h-4" />
                      )}
                      Search
                    </button>
                  </form>
                </motion.div>

                {/* Results */}
                <AnimatePresence mode="wait">
                  {isLoading && (
                    <motion.div
                      key="loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="text-center py-20"
                    >
                      <div className="w-16 h-16 border-4 border-kaiju-pink border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                      <div className="text-kaiju-navy text-xl font-bold">Searching Blockchain...</div>
                      <div className="text-gray-600 mt-2">Querying smart contract directly</div>
                    </motion.div>
                  )}

                  {error && (
                    <motion.div
                      key="error"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="bg-white rounded-2xl p-8 shadow-xl border-2 border-red-200 max-w-2xl mx-auto text-center"
                    >
                      {error.type === ErrorType.NOT_FOUND ? (
                        <>
                          <div className="text-red-500 text-xl font-bold mb-4">NFT Not Found</div>
                          <div className="text-gray-600 mb-6">
                            There is no CryptoKaiju with "{searchedFor}" on the blockchain.
                          </div>
                        </>
                      ) : error.type === ErrorType.VALIDATION ? (
                        <>
                          <div className="text-red-500 text-xl font-bold mb-4">That does not look like an ID</div>
                          <div className="text-gray-600 mb-6">
                            Enter a Token ID (a number such as 1600) or the NFC ID printed with your Kaiju (letters and digits, such as 042C0A8A9F6580).
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-red-500 text-xl font-bold mb-4">We could not check the blockchain</div>
                          <div className="text-gray-600 mb-6">
                            The search for "{searchedFor}" did not get an answer, so we cannot say whether this Kaiju exists. Please try again.
                          </div>
                          <button
                            onClick={retry}
                            className="bg-kaiju-navy text-white font-bold px-6 py-3 rounded-xl hover:bg-kaiju-pink transition-colors mr-3"
                          >
                            Try again
                          </button>
                        </>
                      )}
                      <button
                        onClick={handleReset}
                        className="bg-kaiju-pink text-white font-bold px-6 py-3 rounded-xl hover:bg-kaiju-red transition-colors"
                      >
                        Try Another Search
                      </button>
                    </motion.div>
                  )}

                  {nft && (
                    <motion.div
                      key="success"
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                    >
                      <NFTDisplayCard
                        nft={nft}
                        openSeaData={openSeaData}
                        onShare={handleShare}
                        shareNotice={shareNotice}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </section>
      </main>
    </>
  )
}