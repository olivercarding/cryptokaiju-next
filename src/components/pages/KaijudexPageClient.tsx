// src/components/pages/KaijudexPageClient.tsx - RESTORED ORIGINAL DESIGN WITH CONTENTFUL INTEGRATION
'use client'

import { useEffect, useState, useRef } from 'react'
import { motion, useInView } from 'framer-motion'
import { Search, Database, Filter, Sparkles, Zap, Eye, Package, Star, Award } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import Header from '@/components/layout/Header'
import { type LocalKaijuBatch } from '@/lib/contentful'
import { loopForever } from '@/lib/motion'

interface KaijudexPageClientProps {
  initialBatches: LocalKaijuBatch[]
  initialStats: {
    totalBatches: number
    plushCount: number
    vinylCount: number
    legendaryCount: number
  }
}

// RESTORED: Enhanced polaroid card with original sophisticated design
const CharacterPolaroidCard = ({ batch, index }: { batch: LocalKaijuBatch; index: number }) => {
  const [isHovered, setIsHovered] = useState(false)
  // The card turns over to its NFT while the pointer is on it, while its link
  // has keyboard focus, or when its button is pressed (which also works on touch screens).
  const [isPinned, setIsPinned] = useState(false)
  const [backWanted, setBackWanted] = useState(false)
  const [nftImageFailed, setNftImageFailed] = useState(false)
  const [imageError, setImageError] = useState(false)

  const rarityColors = {
    'Common': 'text-green-600 bg-green-50 border-green-200',
    'Rare': 'text-blue-600 bg-blue-50 border-blue-200', 
    'Ultra Rare': 'text-purple-600 bg-purple-50 border-purple-200',
    'Legendary': 'text-yellow-600 bg-yellow-50 border-yellow-200'
  }

  const CARD_IMAGE_SIZES = '(max-width: 640px) 90vw, 320px'
  const rotations = ['-2deg', '1deg', '-1deg', '2deg', '-1.5deg', '1.5deg']
  const rotation = rotations[index % rotations.length]

  // UPDATED: Handle new Contentful image structure
  const primaryImage = batch.images.physical[0] || '/images/placeholder-kaiju.png'
  
  // Handle both single NFT image (string) and multiple NFT images (array)
  const nftImage = Array.isArray(batch.images.nft) 
    ? batch.images.nft[0] 
    : batch.images.nft
  const hasNftImages = !!nftImage
  const firstNftImage = nftImage
  const isFlipped = hasNftImages && (isHovered || isPinned)
  useEffect(() => {
    if (isFlipped) setBackWanted(true)
  }, [isFlipped])
  const toggleFlip = () => {
    if (isFlipped) {
      setIsPinned(false)
      setIsHovered(false)
    } else {
      setIsPinned(true)
    }
  }

  // Get status and availability info from Contentful data
  const status = batch.availability === 'Mintable' ? 'Available' : 'Secondary Only'
  const isAvailable = batch.availability === 'Mintable'
  const formattedPrice = batch.productInfo?.price 
    ? `${batch.productInfo.price} ${batch.productInfo.currency || 'ETH'}` 
    : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 50, rotate: 0 }}
      animate={{ opacity: 1, y: 0, rotate: rotation }}
      transition={{ duration: 0.6, delay: index * 0.1 }}
      whileHover={{ 
        y: -12, 
        rotate: '0deg',
        scale: 1.03,
        transition: { duration: 0.3 }
      }}
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => setIsHovered(false)}
      className="group relative w-full max-w-[320px] mx-auto"
      style={{ rotate: rotation }}
    >
      <Link
        href={`/kaijudex/${batch.slug}`}
        onFocus={() => setIsHovered(true)}
        onBlur={() => setIsHovered(false)}
      >
        {/* Polaroid-style card */}
        <div className="bg-white rounded-xl p-4 shadow-2xl border-4 border-gray-100 hover:shadow-3xl transition-all duration-500">
          
          {/* Top badges */}
          <div className="absolute -top-2 -right-2 z-10 flex flex-col gap-1">
            {/* Rarity badge */}
            <div className={`px-2 py-1 rounded-full border text-xs font-bold ${rarityColors[batch.rarity]} shadow-lg`}>
              {batch.rarity.toUpperCase()}
            </div>
            
            {/* Featured badge */}
            {batch.featured && (
              <div className="bg-kaiju-pink text-white px-2 py-1 rounded-full text-xs font-bold shadow-lg flex items-center gap-1">
                <Star className="w-3 h-3" aria-hidden="true" />
                FEATURED
              </div>
            )}
            
            {/* Series badge */}
            {batch.series?.isPartOfSeries && (
              <div className="bg-kaiju-purple-dark text-white px-2 py-1 rounded-full text-xs font-bold shadow-lg">
                SERIES
              </div>
            )}
          </div>

          {/* Status badge - top left */}
          <div className="absolute -top-2 -left-2 z-10">
            <div className={`px-2 py-1 rounded-full text-xs font-bold shadow-lg ${
              isAvailable 
                ? 'bg-green-700 text-white' 
                : 'bg-gray-600 text-white'
            }`}>
              {status}
            </div>
          </div>

          {/* Photo area with flip effect */}
          <div className="relative h-64 md:h-72 mb-4 rounded-lg overflow-hidden bg-gradient-to-br from-gray-50 to-gray-100">
            
            {/* Physical product image (front) */}
            <motion.div
              className="absolute inset-0"
              aria-hidden={isFlipped}
              style={{
                transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                backfaceVisibility: 'hidden'
              }}
              transition={{ duration: 0.6, ease: "easeInOut" }}
            >
              <Image
                src={primaryImage}
                alt={`${batch.name} Physical Collectible`}
                fill
                sizes={CARD_IMAGE_SIZES}
                className="object-contain p-4"
                onError={() => setImageError(true)}
              />
              
              {/* Physical product label */}
              <div className="absolute bottom-2 left-2 bg-kaiju-navy/80 text-white text-xs px-2 py-1 rounded flex items-center gap-1">
                <Package className="w-3 h-3" aria-hidden="true" />
                {batch.type} Collectible
              </div>

              {/* Price tag if available */}
              {formattedPrice && (
                <div className="absolute top-2 left-2 bg-green-700 text-white text-xs px-2 py-1 rounded font-bold">
                  {formattedPrice}
                </div>
              )}
            </motion.div>

            {/* NFT image (back). It is not downloaded until the card is first turned over. */}
            {firstNftImage && (
              <motion.div
                className="absolute inset-0"
                aria-hidden={!isFlipped}
                style={{
                  transform: isFlipped ? 'rotateY(0deg)' : 'rotateY(-180deg)',
                  backfaceVisibility: 'hidden'
                }}
                transition={{ duration: 0.6, ease: "easeInOut" }}
              >
                <div className="relative w-full h-full bg-gradient-to-br from-kaiju-navy/10 via-kaiju-purple-light/10 to-kaiju-pink/10">
                  {backWanted && (
                    <Image
                      src={nftImageFailed ? '/images/placeholder-kaiju.png' : firstNftImage}
                      alt={`${batch.name} NFT`}
                      fill
                      sizes={CARD_IMAGE_SIZES}
                      className="object-contain p-6 drop-shadow-2xl"
                      onError={() => setNftImageFailed(true)}
                    />
                  )}
                </div>
                
                {/* NFT label */}
                <div className="absolute bottom-2 left-2 bg-kaiju-navy/80 text-white text-xs px-2 py-1 rounded flex items-center gap-1">
                  <Database className="w-3 h-3" aria-hidden="true" />
                  Digital NFT
                </div>
              </motion.div>
            )}

            {/* Physical only indicator */}
            {!hasNftImages && (
              <div className="absolute top-2 right-2 bg-yellow-400/90 text-yellow-900 px-2 py-1 rounded text-xs font-bold">
                Physical Only
              </div>
            )}
          </div>

          {/* Polaroid caption area - enhanced */}
          <div className="text-center space-y-2">
            <div className="flex items-center justify-center gap-2 mb-2 text-xs">
              <span className="text-kaiju-pink font-mono font-bold">#{batch.id}</span>
              {batch.colors.length > 0 && (
                <span className="text-kaiju-navy/70">{batch.colors.slice(0, 2).join(', ')}</span>
              )}
              {batch.estimatedSupply && (
                <span className="text-kaiju-navy/70">~{batch.estimatedSupply}</span>
              )}
            </div>
            
            <motion.h3 
              className="text-xl font-black text-kaiju-navy tracking-tight handwritten"
              animate={{ 
                color: isHovered ? '#FF005C' : '#1f2760'
              }}
              transition={{ duration: 0.3 }}
            >
              {batch.name}
            </motion.h3>
            
            <p className="text-sm text-kaiju-navy/70 italic line-clamp-2">
              "{batch.essence}"
            </p>

            {/* Marketing tagline if available */}
            {batch.marketing?.tagline && (
              <p className="text-xs text-kaiju-pink font-semibold">
                {batch.marketing.tagline}
              </p>
            )}

            {/* Series info */}
            {batch.series?.isPartOfSeries && batch.series?.name && (
              <div className="text-xs text-kaiju-purple-dark font-medium">
                Part of {batch.series.name}
                {batch.series.position && ` (#${batch.series.position})`}
              </div>
            )}

            {/* Bottom stats */}
            <div className="flex justify-between text-xs text-kaiju-navy/70 mt-3 pt-2 border-t border-gray-200">
              <span>{batch.discoveredDate}</span>
              <span>{batch.availability}</span>
            </div>
          </div>
        </div>
      </Link>

      {/* Turns the card over. Outside the link, because a button cannot sit inside one. */}
      {hasNftImages && (
        <button
          type="button"
          onClick={toggleFlip}
          className="absolute top-7 right-7 z-10 min-h-8 bg-black/70 backdrop-blur-sm text-white text-xs font-semibold px-3 rounded hover:bg-black focus-visible:bg-black transition-colors"
        >
          {isFlipped ? 'Show collectible' : 'Show NFT'}
          <span className="sr-only">: {batch.name}</span>
        </button>
      )}
    </motion.div>
  )
}

// RESTORED: Enhanced filter pills with original styling
const FilterPills = ({ 
  selectedType, 
  selectedRarity, 
  selectedAvailability,
  showFeaturedOnly,
  onTypeChange, 
  onRarityChange,
  onAvailabilityChange,
  onFeaturedChange,
  onClearFilters 
}: {
  selectedType: string
  selectedRarity: string
  selectedAvailability: string
  showFeaturedOnly: boolean
  onTypeChange: (type: string) => void
  onRarityChange: (rarity: string) => void
  onAvailabilityChange: (availability: string) => void
  onFeaturedChange: (featured: boolean) => void
  onClearFilters: () => void
}) => {
  const types = ['All', 'Plush', 'Vinyl']
  const rarities = ['All', 'Common', 'Rare', 'Ultra Rare', 'Legendary']
  const availabilities = ['All', 'Secondary', 'Mintable']

  const hasFilters = selectedType !== 'All' || 
                    selectedRarity !== 'All' || 
                    selectedAvailability !== 'All' || 
                    showFeaturedOnly

  return (
    <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6 border border-white/20 mb-8">
      <div className="flex flex-wrap gap-4 items-center justify-center">
        <div className="flex items-center gap-2">
          <Filter className="w-5 h-5 text-white" />
          <span className="font-semibold text-white">Discover:</span>
        </div>
        
        {/* Type Filter */}
        <div className="flex gap-2">
          {types.map(type => (
            <button
              key={type}
              onClick={() => onTypeChange(type)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                selectedType === type
                  ? 'bg-kaiju-pink text-white shadow-lg'
                  : 'bg-white/20 text-white hover:bg-white/30 backdrop-blur-sm'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        {/* Rarity Filter */}
        <div className="flex gap-2">
          {rarities.map(rarity => (
            <button
              key={rarity}
              onClick={() => onRarityChange(rarity)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                selectedRarity === rarity
                  ? 'bg-kaiju-pink text-white shadow-lg'
                  : 'bg-white/20 text-white hover:bg-white/30 backdrop-blur-sm'
              }`}
            >
              {rarity}
            </button>
          ))}
        </div>

        {/* Availability Filter */}
        <div className="flex gap-2">
          {availabilities.map(availability => (
            <button
              key={availability}
              onClick={() => onAvailabilityChange(availability)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                selectedAvailability === availability
                  ? 'bg-kaiju-pink text-white shadow-lg'
                  : 'bg-white/20 text-white hover:bg-white/30 backdrop-blur-sm'
              }`}
            >
              {availability}
            </button>
          ))}
        </div>

        {/* Featured Toggle */}
        <button
          onClick={() => onFeaturedChange(!showFeaturedOnly)}
          className={`px-4 py-2 rounded-full text-sm font-medium transition-all flex items-center gap-2 ${
            showFeaturedOnly
              ? 'bg-kaiju-pink text-white shadow-lg'
              : 'bg-white/20 text-white hover:bg-white/30 backdrop-blur-sm'
          }`}
        >
          <Star className="w-4 h-4" />
          Featured Only
        </button>

        {/* Clear Filters */}
        {hasFilters && (
          <button
            onClick={onClearFilters}
            className="px-4 py-2 bg-white/20 text-white rounded-full text-sm font-medium hover:bg-white/30 transition-colors backdrop-blur-sm"
          >
            Clear All
          </button>
        )}
      </div>
    </div>
  )
}

export default function KaijudexPageClient({ initialBatches, initialStats }: KaijudexPageClientProps) {
  const [selectedType, setSelectedType] = useState('All')
  const [selectedRarity, setSelectedRarity] = useState('All')
  const [selectedAvailability, setSelectedAvailability] = useState('All')
  const [showFeaturedOnly, setShowFeaturedOnly] = useState(false)
  
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })

  // Enhanced filtering with new schema fields
  const filteredBatches = initialBatches.filter(batch => {
    const typeMatch = selectedType === 'All' || batch.type === selectedType
    const rarityMatch = selectedRarity === 'All' || batch.rarity === selectedRarity
    const availabilityMatch = selectedAvailability === 'All' || batch.availability === selectedAvailability
    const featuredMatch = !showFeaturedOnly || batch.featured
    
    return typeMatch && rarityMatch && availabilityMatch && featuredMatch
  })

  const handleClearFilters = () => {
    setSelectedType('All')
    setSelectedRarity('All')
    setSelectedAvailability('All')
    setShowFeaturedOnly(false)
  }

  const { totalBatches, plushCount, vinylCount, legendaryCount } = initialStats

  return (
    <>
      <Header />
      
      <main id="main-content" tabIndex={-1} className="text-kaiju-navy overflow-x-hidden">
        {/* RESTORED: Hero Section with original particle effects */}
        <section className="relative bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy overflow-hidden pt-32 lg:pt-40 pb-16 lg:pb-20">
          {/* RESTORED: Animated background elements */}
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

          {/* RESTORED: Floating particles */}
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
          
          <div className="relative z-10 max-w-7xl mx-auto px-6 text-center">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="mb-8"
            >
              <div className="flex items-center justify-center gap-3 mb-6">
                <Database className="w-8 h-8 text-kaiju-pink-light" />
                <h1 className="text-4xl md:text-5xl lg:text-6xl font-black text-white">
                  Everything you ever wanted to know about CryptoKaiju..
                </h1>
              </div>
              <p className="text-xl text-white/90 max-w-3xl mx-auto leading-relaxed">
                Discover all {totalBatches} unique CryptoKaiju designs and find out more about your favourite characters.
              </p>
            </motion.div>

            {/* RESTORED: Enhanced stats showcase */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8"
            >
              {[
                { label: 'Character Designs', value: totalBatches, color: 'text-white', icon: Database },
                { label: 'Plush Collectibles', value: plushCount, color: 'text-white', icon: Package },
                { label: 'Vinyl Figures', value: vinylCount, color: 'text-white', icon: Award },
                { label: 'Legendary Designs', value: legendaryCount, color: 'text-yellow-400', icon: Star }
              ].map((stat, index) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.3 + index * 0.1 }}
                  className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20"
                >
                  <div className="flex items-center justify-center gap-2 mb-2">
                    <stat.icon className="w-5 h-5 text-kaiju-pink-light" />
                  </div>
                  <div className={`text-2xl font-black ${stat.color} mb-1`}>{stat.value}</div>
                  <div className="text-white/80 text-sm font-medium">{stat.label}</div>
                </motion.div>
              ))}
            </motion.div>

            {/* RESTORED: Enhanced filters */}
            <FilterPills
              selectedType={selectedType}
              selectedRarity={selectedRarity}
              selectedAvailability={selectedAvailability}
              showFeaturedOnly={showFeaturedOnly}
              onTypeChange={setSelectedType}
              onRarityChange={setSelectedRarity}
              onAvailabilityChange={setSelectedAvailability}
              onFeaturedChange={setShowFeaturedOnly}
              onClearFilters={handleClearFilters}
            />

            {/* RESTORED: Quick Links */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="flex flex-col sm:flex-row gap-4 justify-center"
            >
              <Link
                href="/nft"
                className="bg-white/10 backdrop-blur-sm border border-white/20 text-white font-bold px-6 py-3 rounded-xl hover:bg-white/20 transition-all flex items-center gap-2"
              >
                <Search className="w-5 h-5" />
                Lookup by NFC ID
              </Link>
              <Link
                href="/#hero"
                className="bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold px-6 py-3 rounded-xl hover:shadow-lg transition-all flex items-center gap-2"
              >
                <Package className="w-5 h-5" />
                Mint Mystery Box
              </Link>
            </motion.div>
          </div>
        </section>

        {/* RESTORED: Gallery Section with original styling */}
        <section className="bg-gradient-to-br from-kaiju-light-pink to-white py-20 px-6" ref={ref}>
          <div className="max-w-7xl mx-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={isInView ? { opacity: 1 } : {}}
              transition={{ duration: 0.8 }}
              className="text-center mb-12"
            >
              <h2 className="text-3xl font-bold text-kaiju-navy mb-4">
                Character Collection ({filteredBatches.length})
              </h2>
              <p className="text-kaiju-navy/70 max-w-2xl mx-auto">
                {selectedType !== 'All' || selectedRarity !== 'All' || selectedAvailability !== 'All' || showFeaturedOnly
                  ? `Filtered results • Hover each card to see the NFT version (if available)`
                  : 'Browse all collectible designs • Hover each card to see the NFT version (if available)'
                }
              </p>
            </motion.div>

            {filteredBatches.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                {filteredBatches.map((batch, index) => (
                  <CharacterPolaroidCard key={batch.id} batch={batch} index={index} />
                ))}
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-20"
              >
                <Zap className="w-16 h-16 text-kaiju-pink mx-auto mb-4" />
                <h3 className="text-xl font-bold text-kaiju-navy mb-2">No designs found</h3>
                <p className="text-kaiju-navy/70 mb-6">
                  Try adjusting your filters to see more results.
                </p>
                <button
                  onClick={handleClearFilters}
                  className="bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold px-6 py-3 rounded-xl hover:shadow-lg transition-all"
                >
                  Clear All Filters
                </button>
              </motion.div>
            )}

            {/* RESTORED: Bottom CTA */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, delay: 0.6 }}
              className="text-center mt-16"
            >
              <div className="bg-white rounded-2xl p-8 shadow-xl border-2 border-gray-100 max-w-2xl mx-auto">
                <h3 className="text-2xl font-bold text-kaiju-navy mb-4">Ready to Collect?</h3>
                <p className="text-kaiju-navy/70 mb-6">
                  Each mystery box contains an amazing design. Start your CryptoKaiju collection today!
                </p>
                <Link
                  href="/#hero"
                  className="inline-flex items-center gap-3 bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold text-lg px-8 py-4 rounded-xl shadow-xl hover:shadow-2xl transition-all duration-300 hover:scale-105"
                >
                  <Sparkles className="w-5 h-5" />
                  Open Mystery Box
                  <Package className="w-5 h-5" />
                </Link>
              </div>
            </motion.div>
          </div>
        </section>
      </main>
    </>
  )
}