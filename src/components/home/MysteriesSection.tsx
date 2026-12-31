// src/components/home/MysteriesSection.tsx
'use client'

import { useEffect, useState, useRef } from 'react'
import { motion, useInView } from 'framer-motion'
import { ChevronRight, Sparkles } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { scrollBehavior } from '@/lib/motion'

const MotionLink = motion.create(Link)

interface Character {
  name: string
  type: string
  essence: string
  description: string
  nftImage: string
  physicalImage: string
  backgroundColor: string
  /** The character's page on this site. */
  url: string
}

interface MysteriesSectionProps {
  title?: string
  subtitle?: string
  characters: Character[]
}

const PLACEHOLDER_IMAGE = '/images/placeholder-kaiju.png'
// The cards sit one per row on phones and two per row above that, never wider than 420px.
const CARD_IMAGE_SIZES = '(max-width: 767px) 90vw, 400px'

/** A card image that falls back to the placeholder if its file cannot be loaded. */
function CardImage({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <Image
      src={failed ? PLACEHOLDER_IMAGE : src}
      alt={alt}
      fill
      sizes={CARD_IMAGE_SIZES}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}

function PhysicalProductCard({ 
  character, 
  index
}: { 
  character: Character
  index: number
}) {
  // The card shows the toy, and turns over to show its NFT: while the pointer
  // is over it, or when its button is pressed (which also works by keyboard
  // and on touch screens).
  const [isHovered, setIsHovered] = useState(false)
  const [isPinned, setIsPinned] = useState(false)
  const isFlipped = isHovered || isPinned
  // The NFT picture is not downloaded until the card is first turned over.
  const [backWanted, setBackWanted] = useState(false)
  useEffect(() => {
    if (isFlipped) setBackWanted(true)
  }, [isFlipped])

  const toggle = () => {
    if (isFlipped) {
      setIsPinned(false)
      setIsHovered(false)
    } else {
      setIsPinned(true)
    }
  }
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: index * 0.15 }}
      whileHover={{ 
        y: -8, 
        scale: 1.01
      }}
      className="relative w-full max-w-[420px] mx-auto"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="bg-white rounded-2xl p-6 md:p-8 shadow-2xl border-4 border-gray-100 hover:shadow-3xl transition-all duration-500 min-h-[600px] flex flex-col">
        
        {/* Step number badge */}
        <div aria-hidden="true" className="absolute -top-3 -left-3 w-12 h-12 bg-kaiju-pink rounded-full border-4 border-white shadow-lg flex items-center justify-center z-10">
          <span className="text-white font-black text-lg">{index + 1}</span>
        </div>

        {/* Media container with fixed height */}
        <div className={`relative h-80 md:h-96 mb-6 rounded-xl overflow-hidden ${character.backgroundColor} flex-shrink-0`}>
          
          {/* Front side - Physical product */}
          <motion.div
            className="absolute inset-0 backface-hidden p-4"
            aria-hidden={isFlipped}
            style={{
              transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              backfaceVisibility: 'hidden',
              // The side facing away is not drawn at all. Hiding its back face is
              // not enough: browsers still paint blurred labels inside it, mirrored.
              visibility: isFlipped ? 'hidden' : 'visible'
            }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <div className="relative w-full h-full">
              <CardImage
                src={character.physicalImage}
                alt={`${character.name} physical collectible`}
                className="object-contain drop-shadow-lg"
              />
            </div>
            
            <div className="absolute bottom-2 left-2 bg-kaiju-navy/80 backdrop-blur-sm text-white text-sm font-semibold px-3 py-1 rounded-full">
              {character.type} Collectible
            </div>
          </motion.div>

          {/* Back side - NFT */}
          <motion.div
            className="absolute inset-0 backface-hidden"
            aria-hidden={!isFlipped}
            style={{
              transform: isFlipped ? 'rotateY(0deg)' : 'rotateY(-180deg)',
              backfaceVisibility: 'hidden',
              // The side facing away is not drawn at all. Hiding its back face is
              // not enough: browsers still paint blurred labels inside it, mirrored.
              visibility: isFlipped ? 'visible' : 'hidden'
            }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <div className={`w-full h-full p-8 ${character.backgroundColor} bg-gradient-to-br from-white/20 to-transparent`}>
              <div className="relative w-full h-full">
                {backWanted && (
                  <CardImage
                    src={character.nftImage}
                    alt={`${character.name} NFT`}
                    className="object-contain drop-shadow-2xl"
                  />
                )}
              </div>
            </div>
            
            <div className="absolute bottom-2 right-2 bg-kaiju-navy/80 backdrop-blur-sm text-white text-sm font-semibold px-3 py-1 rounded-full">
              Digital NFT
            </div>
          </motion.div>

          {/* Turns the card over */}
          <button
            type="button"
            onClick={toggle}
            className="absolute top-2 right-2 min-h-11 bg-black/70 backdrop-blur-sm text-white text-xs font-semibold px-4 rounded-full hover:bg-black focus-visible:bg-black transition-colors"
          >
            {isFlipped ? 'Show collectible' : 'Show NFT'}
            <span className="sr-only">: {character.name}</span>
          </button>

          {/* Type badge */}
          <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm text-kaiju-navy text-xs font-bold px-2 py-1 rounded-full border border-gray-200">
            {character.type}
          </div>
        </div>

        {/* Content section - grows to fill available space */}
        <div className="text-center space-y-4 flex-grow flex flex-col">
          <motion.h3 
            className="text-2xl font-black text-kaiju-navy tracking-tight"
            animate={{ 
              color: isHovered ? '#FF005C' : '#1f2760'
            }}
            transition={{ duration: 0.3 }}
          >
            {character.name}
          </motion.h3>
          
          <div className="space-y-3 flex-grow">
            <div className="flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4 text-kaiju-pink" aria-hidden="true" />
              <span className="text-sm font-semibold text-kaiju-pink">
                {character.essence}
              </span>
              <Sparkles className="w-4 h-4 text-kaiju-pink" aria-hidden="true" />
            </div>
            
            <p className="text-sm text-kaiju-navy/70 leading-relaxed">
              {character.description}
            </p>
          </div>

          {/* Button at bottom - fixed positioning */}
          <div className="pt-4">
            <MotionLink
              href={character.url}
              className="block w-full text-center bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold py-3 px-6 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300"
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
            >
              <span className="flex items-center justify-center gap-2">
                Discover {character.name}
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </span>
            </MotionLink>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

function MysteriesSection({
  title = "Physical Collectibles Available",
  subtitle = "Each mystery box contains one of these incredible physical collectibles, each paired with a unique NFT. Check out what you can collect!",
  characters,
}: MysteriesSectionProps) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })

  const handleMainCTAClick = () => {
    const heroElement = document.querySelector('#hero')
    if (heroElement) {
      heroElement.scrollIntoView({ behavior: scrollBehavior() })
    }
  }

  return (
    <section className="bg-kaiju-light-pink py-20 px-6" id="mysteries" ref={ref} aria-labelledby="mysteries-heading">
      <div className="max-w-7xl mx-auto">
        <motion.div
          className="text-center mb-16"
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8 }}
        >
          <h2 id="mysteries-heading" className="text-3xl sm:text-4xl lg:text-5xl font-black mb-6 text-kaiju-navy leading-tight">
            {title}
          </h2>
          <p className="text-lg text-kaiju-navy/70 max-w-3xl mx-auto leading-relaxed">
            {subtitle}
          </p>
        </motion.div>

        {/* Grid with better spacing and responsive layout - fixed heights to prevent overlap */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 mb-16 max-w-6xl mx-auto">
          {characters.map((character, index) => (
            <div key={character.name} className="flex justify-center h-full">
              <PhysicalProductCard
                character={character}
                index={index}
              />
            </div>
          ))}
        </div>

        {/* Main CTA */}
        <motion.div
          className="text-center"
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8, delay: 0.8 }}
        >
          <motion.button
            onClick={handleMainCTAClick}
            className="bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-black text-xl px-12 py-4 rounded-full shadow-2xl hover:shadow-kaiju-pink/25 transition-all duration-300 flex items-center justify-center gap-3 mx-auto border-4 border-white/20"
            whileHover={{ scale: 1.05, y: -3 }}
            whileTap={{ scale: 0.95 }}
          >
            <Sparkles className="w-6 h-6" aria-hidden="true" />
            <span>Open Your Mystery Box</span>
            <ChevronRight className="w-6 h-6" aria-hidden="true" />
          </motion.button>
        </motion.div>
      </div>
    </section>
  )
}

export default MysteriesSection