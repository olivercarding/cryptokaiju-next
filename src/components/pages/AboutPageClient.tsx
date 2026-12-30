// src/components/pages/AboutPageClient.tsx - Client Component for About Page
'use client'

import { motion } from 'framer-motion'
import { ArrowLeft, Users, Heart, Zap } from 'lucide-react'
import Link from 'next/link'
import Header from '@/components/layout/Header'
import HeroBackdrop from '@/components/shared/HeroBackdrop'
import { FOUNDED_YEAR } from '@/content/site'

// Written out in full so the stylesheet includes them.
const STAT_COLUMNS: Record<number, string> = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' }

interface AboutPageClientProps {
  /** How many Kaiju exist, rounded down and ready to show, from the blockchain. null if unknown. */
  mintedBadge: string | null
  /** How many designs the Kaijudex lists. null if unknown. */
  designCount: number | null
}

export default function AboutPageClient({ mintedBadge, designCount }: AboutPageClientProps) {
  const stats = [
    { label: 'Launched', value: String(FOUNDED_YEAR) },
    ...(mintedBadge ? [{ label: 'Kaiju Minted', value: mintedBadge }] : []),
    ...(designCount ? [{ label: designCount === 1 ? 'Character Design' : 'Character Designs', value: String(designCount) }] : []),
  ]
  return (
    <>
      <Header />
      
      <main id="main-content" tabIndex={-1} className="text-kaiju-navy overflow-x-hidden">
        {/* Dark Hero Section */}
        <section className="relative bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy overflow-hidden pt-32 lg:pt-40 pb-16 lg:pb-20">
          <HeroBackdrop />
          
          <div className="relative z-10 max-w-7xl mx-auto px-6">
            {/* Back Navigation */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="mb-8"
            >
              <Link 
                href="/"
                className="inline-flex items-center gap-2 text-white hover:text-kaiju-pink-light transition-colors font-mono"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Home
              </Link>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="text-center"
            >
              <div className="flex items-center justify-center gap-3 mb-6">
                <Users className="w-8 h-8 text-kaiju-pink-light" />
                <h1 className="text-4xl md:text-5xl font-black text-white">
                  About CryptoKaiju
                </h1>
              </div>
              <p className="text-xl text-white/90 max-w-3xl mx-auto">
                Bridging the gap between digital collectibles and physical toys through innovative blockchain technology.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Light Content Section */}
        <section className="bg-gradient-to-br from-kaiju-light-pink to-white py-20 px-6">
          <div className="max-w-6xl mx-auto">
            
            {/* Pioneer Story */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="text-center mb-16"
            >
              <div className="inline-flex items-center gap-2 bg-kaiju-pink/10 text-kaiju-pink font-bold px-4 py-2 rounded-full mb-6">
                <Zap className="w-4 h-4" />
                World's First
              </div>
              <h2 className="text-3xl font-bold text-kaiju-navy mb-6">Pioneering Connected Collectibles</h2>
              <p className="text-lg text-kaiju-navy/70 leading-relaxed max-w-3xl mx-auto">
                CryptoKaiju stands as the <strong>world's first vinyl toy company</strong> to fully bridge physical and digital realms through blockchain technology. Spun out of KnownOrigin and founded in 2018 by Oliver Carding, we created connected products that solve authenticity and provenance challenges in the collectibles market by linking physical toys to verifiable digital ownership and exclusive experiences.
              </p>
            </motion.div>

            {/* Innovation Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="bg-white rounded-3xl p-8 shadow-xl border-2 border-gray-100 mb-12"
            >
              <div className="text-center mb-8">
                <Zap className="w-12 h-12 text-kaiju-pink mx-auto mb-4" />
                <h3 className="text-2xl font-bold text-kaiju-navy mb-4">The Innovation That Changed Everything</h3>
                <p className="text-kaiju-navy/70 max-w-2xl mx-auto">
                  Each collectible contains a tamper-resistant NFC chip encrypted with a unique serial number that cannot be duplicated. When scanned, it reveals attributes that directly correspond to an ERC-721 compliant NFT on the Ethereum blockchain, creating our breakthrough connected products technology.
                </p>
              </div>
            </motion.div>

            {/* Partnerships Grid */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.3 }}
              className="mb-12"
            >
              <h3 className="text-2xl font-bold text-kaiju-navy text-center mb-8">Groundbreaking Partnerships</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-2xl p-6 border-2 border-purple-200">
                  {/* No logo file for this partner is in the project, so the name is the heading.
                      To use a logo, add it under public/images/ and put an <img> here as for Dapper Labs. */}
                  <div className="flex items-center justify-center h-16 mb-6">
                    <h4 className="text-2xl font-black tracking-tight text-kaiju-navy text-center">The Sandbox</h4>
                  </div>
                  <p className="text-sm text-kaiju-navy/70 text-center">
                    Created toys that unlock metaverse assets, wearables, and in-game characters.
                  </p>
                </div>
                
                <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-2xl p-6 border-2 border-orange-200">
                  {/* No logo file for this partner is in the project, so the name is the heading.
                      To use a logo, add it under public/images/ and put an <img> here as for Dapper Labs. */}
                  <div className="flex items-center justify-center h-16 mb-6">
                    <h4 className="text-2xl font-black tracking-tight text-kaiju-navy text-center">Sacramento Kings</h4>
                  </div>
                  <p className="text-sm text-kaiju-navy/70 text-center">
                    <strong>First physical crypto-collectible in professional sports</strong> with scavenger hunts offering exclusive experiences and prizes.
                  </p>
                </div>
                
                <div className="bg-gradient-to-br from-pink-50 to-pink-100 rounded-2xl p-6 border-2 border-pink-200">
                  <div className="flex justify-center mb-6">
                    <img src="/images/dapper_labs_logo.svg" alt="Dapper Labs" className="h-16 w-auto object-contain" />
                  </div>
                  <h4 className="font-bold text-kaiju-navy mb-2 text-center">Dapper Labs</h4>
                  <p className="text-sm text-kaiju-navy/70 text-center">
                    CryptoKitties collaboration linking individual toys to specific digital cats.
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Stats Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.4 }}
              className="bg-gradient-to-r from-kaiju-navy to-kaiju-purple-dark rounded-3xl p-8 text-white mb-12"
            >
              <h3 className="text-2xl font-bold text-center mb-8">Proven Track Record</h3>
              {/* Every figure here is read from somewhere: the launch year from
                  the site's own facts, the rest from the blockchain and the
                  Kaijudex. A figure that could not be read is left out. */}
              <dl className={`grid grid-cols-1 ${STAT_COLUMNS[stats.length] ?? ''} gap-6 text-center`}>
                {stats.map(stat => (
                  <div key={stat.label} className="flex flex-col-reverse">
                    <dt className="text-sm opacity-90">{stat.label}</dt>
                    <dd className="text-3xl font-black text-kaiju-pink-light mb-2">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            </motion.div>

            {/* Recognition & Community */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8, delay: 0.5 }}
                className="bg-white rounded-2xl p-6 shadow-xl border-2 border-gray-100"
              >
                <Zap className="w-12 h-12 text-kaiju-pink mb-4" />
                <h4 className="text-xl font-bold text-kaiju-navy mb-3">Industry Recognition</h4>
                <p className="text-kaiju-navy/70 text-sm mb-4">
                  Featured in <strong>Forbes</strong> and recognized as the "blockchain-enabled Amiibo" of Ethereum. 
                  Established thought leadership at NFT.NYC and Berlin Blockchain Week.
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8, delay: 0.6 }}
                className="bg-white rounded-2xl p-6 shadow-xl border-2 border-gray-100"
              >
                <Users className="w-12 h-12 text-kaiju-pink mb-4" />
                <h4 className="text-xl font-bold text-kaiju-navy mb-3">Community-Driven Excellence</h4>
                <p className="text-kaiju-navy/70 text-sm">
                  We've built more than a product—we've cultivated a passionate community of collectors who value authenticity, innovation, and quality through organic growth.
                </p>
              </motion.div>
            </div>

            {/* CTA */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.7 }}
              className="text-center"
            >
              <div className="mb-4">
                <p className="text-lg font-bold text-kaiju-navy">Where physical meets digital, and collecting meets innovation.</p>
              </div>
              <Link
                href="/#hero"
                className="inline-flex items-center gap-3 bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold text-lg px-8 py-4 rounded-xl shadow-xl hover:shadow-2xl transition-all duration-300 hover:scale-105"
              >
                <Zap className="w-5 h-5" />
                Start Your Collection
              </Link>
            </motion.div>
          </div>
        </section>
      </main>
    </>
  )
}