// src/components/pages/HomePageClient.tsx
'use client'

import Header from '@/components/layout/Header'
import HeroSection from '@/components/home/HeroSection'
import HowItWorksSection from '@/components/home/HowItWorksSection'
import MysteriesSection from '@/components/home/MysteriesSection'
import CTASection from '@/components/home/CTASection'
import { useMintPrice } from '@/lib/hooks/useMintPrice'
import { useTotalSupply } from '@/lib/hooks/useTotalSupply'
import { scrollBehavior } from '@/lib/motion'
import { howItWorksSteps, mysteryDesigns, physicalCollectibles } from '@/content/home'

export default function HomePageClient() {
  
  // Figures come from the contracts. One that could not be read is left out
  // (the price says so, because it decides whether minting is possible).
  const { priceInWei, priceFormatted, isLoading: isLoadingPrice } = useMintPrice()
  const { totalSupply } = useTotalSupply()
  const ctaStats = [
    ...(isLoadingPrice
      ? []
      : [{ label: 'Price per Box', value: priceInWei > BigInt(0) ? priceFormatted : 'Unavailable' }]),
    ...(totalSupply !== null ? [{ label: 'Kaiju Minted', value: totalSupply.toLocaleString() }] : []),
  ]

  // Event handlers
  const handleMint = (quantity: number) => {
    console.log(`Mint button clicked - Quantity: ${quantity}`)
    // Mint logic is handled in HeroSection with Thirdweb
  }

  const handleViewPossibilities = () => {
    console.log('View possibilities clicked')
    // Navigate to mysteries section
    const element = document.querySelector('#mysteries')
    if (element) {
      element.scrollIntoView({ behavior: scrollBehavior() })
    }
  }

  const handleCTAAction = () => {
    console.log('CTA action clicked')
    // Navigate to hero section for minting
    const element = document.querySelector('#hero')
    if (element) {
      element.scrollIntoView({ behavior: scrollBehavior() })
    }
  }

  return (
    <>
      <Header />
      
      <main id="main-content" tabIndex={-1} className="text-kaiju-navy overflow-x-hidden">
        <section id="hero">
          <HeroSection 
            mysteryDesigns={mysteryDesigns}
            onMint={handleMint}
            onViewPossibilities={handleViewPossibilities}
          />
        </section>
        
        <HowItWorksSection 
          title="How it works"
          steps={howItWorksSteps}
          rotations={['-3deg', '2deg', '-2deg']}
        />
        
        <MysteriesSection 
          title="Physical Collectibles Available"
          subtitle="Each mystery box contains one of these incredible physical collectibles, each paired with a unique NFT. Check out what you can mint!"
          characters={physicalCollectibles}
        />
        
        <section id="community">
          <CTASection 
            title="Ready to Discover Your Kaiju?"
            subtitle="Every mystery box is a surprise. Will you uncover a rare vinyl figure or a cuddly plush companion?"
            buttonText="Open Mystery Box"
            stats={ctaStats}
            onAction={handleCTAAction}
            variant="mystery"
          />
        </section>
      </main>
    </>
  )
}