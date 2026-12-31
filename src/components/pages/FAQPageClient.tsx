// src/components/pages/FAQPageClient.tsx - Client Component for FAQ Page
'use client'

import { motion } from 'framer-motion'
import { ArrowLeft, HelpCircle, ChevronDown, ChevronUp, Zap, Shield, Package, CreditCard } from 'lucide-react'
import Link from 'next/link'
import { useState, type JSX } from 'react'
import Header from '@/components/layout/Header'
import { CLOSED_PANEL } from '@/lib/motion'
import type { FaqIcon, FaqSection } from '@/content/faq'
import HeroBackdrop from '@/components/shared/HeroBackdrop'

const sectionIcons: Record<FaqIcon, JSX.Element> = {
  help: <HelpCircle className="w-5 h-5" />,
  shield: <Shield className="w-5 h-5" />,
  zap: <Zap className="w-5 h-5" />,
  package: <Package className="w-5 h-5" />,
  card: <CreditCard className="w-5 h-5" />,
}

// How the plain HTML of an answer is dressed: spacing, lists and links.
const ANSWER_STYLE = [
  'px-6 pb-6 text-gray-700 leading-relaxed space-y-3',
  '[&_ul]:list-disc [&_ul]:list-inside [&_ul]:space-y-1 [&_ul]:ml-4',
  '[&_div]:space-y-2 [&_div]:ml-4',
  '[&_a]:text-kaiju-pink [&_a]:underline [&_a:hover]:text-kaiju-red',
].join(' ')

export default function FAQPageClient({ sections: faqSections }: { sections: FaqSection[] }) {
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({})

  const toggleItem = (sectionIndex: number, itemIndex: number) => {
    const key = `${sectionIndex}-${itemIndex}`
    setOpenItems(prev => ({ ...prev, [key]: !prev[key] }))
  }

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
                <HelpCircle className="w-8 h-8 text-kaiju-pink-light" />
                <h1 className="text-4xl md:text-5xl font-black text-white">
                  Frequently Asked Questions
                </h1>
              </div>
              <p className="text-xl text-white/90 max-w-3xl mx-auto">
                Get answers to common questions about CryptoKaiju NFTs, physical collectibles, and how it all works.
              </p>
            </motion.div>
          </div>
        </section>

        {/* FAQ Content Section */}
        <section className="bg-gradient-to-br from-kaiju-light-pink to-white py-20 px-6">
          <div className="max-w-4xl mx-auto">
            {faqSections.map((section, sectionIndex) => (
              <motion.div
                key={sectionIndex}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: sectionIndex * 0.1 }}
                className="mb-12"
              >
                {/* Section Header */}
                <div className="flex items-center gap-3 mb-6">
                  <div className="text-kaiju-pink" aria-hidden="true">
                    {sectionIcons[section.icon]}
                  </div>
                  <h2 className="text-2xl font-bold text-kaiju-navy">{section.title}</h2>
                </div>

                {/* FAQ Items */}
                <div className="space-y-4">
                  {section.items.map((item, itemIndex) => {
                    const isOpen = !!openItems[`${sectionIndex}-${itemIndex}`]
                    const buttonId = `faq-${sectionIndex}-${itemIndex}`
                    const panelId = `${buttonId}-answer`
                    
                    return (
                      <div
                        key={itemIndex}
                        className="bg-white rounded-2xl shadow-lg border-2 border-gray-100 overflow-hidden"
                      >
                        <h3>
                          <button
                            type="button"
                            id={buttonId}
                            aria-expanded={isOpen}
                            aria-controls={panelId}
                            onClick={() => toggleItem(sectionIndex, itemIndex)}
                            className="w-full px-6 py-5 text-left flex items-center justify-between hover:bg-gray-50 transition-colors"
                          >
                            <span className="text-lg font-semibold text-kaiju-navy pr-4">
                              {item.question}
                            </span>
                            <span className="text-kaiju-pink flex-shrink-0" aria-hidden="true">
                              {isOpen ? (
                                <ChevronUp className="w-5 h-5" />
                              ) : (
                                <ChevronDown className="w-5 h-5" />
                              )}
                            </span>
                          </button>
                        </h3>
                        
                        {/* A closed answer is hidden from the keyboard and screen readers, so the links inside it cannot be reached. */}
                        <motion.div
                          id={panelId}
                          role="region"
                          aria-labelledby={buttonId}
                          initial={false}
                          animate={{
                            height: isOpen ? 'auto' : 0,
                            opacity: isOpen ? 1 : 0
                          }}
                          transition={{ duration: 0.3 }}
                          className={`overflow-hidden ${isOpen ? 'visible' : CLOSED_PANEL}`}
                        >
                          {/* The answers are written in src/content/faq.ts, not taken from visitors or the CMS. */}
                          <div className={ANSWER_STYLE} dangerouslySetInnerHTML={{ __html: item.answer }} />
                        </motion.div>
                      </div>
                    )
                  })}
                </div>
              </motion.div>
            ))}

            {/* CTA */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.6 }}
              className="text-center mt-16"
            >
              <div className="bg-white rounded-2xl p-8 shadow-xl border-2 border-gray-100">
                <h3 className="text-2xl font-bold text-kaiju-navy mb-4">Ready to Start Collecting?</h3>
                <p className="text-kaiju-navy/70 mb-6">
                  Now that you know how CryptoKaiju work, explore the collection and start minting your unique Kaiju!
                </p>
                <Link
                  href="/#hero"
                  className="inline-flex items-center gap-3 bg-gradient-to-r from-kaiju-pink-deep to-kaiju-red text-white font-bold text-lg px-8 py-4 rounded-xl shadow-xl hover:shadow-2xl transition-all duration-300 hover:scale-105"
                >
                  <Zap className="w-5 h-5" />
                  Start Collecting
                </Link>
              </div>
            </motion.div>
          </div>
        </section>
      </main>
    </>
  )
}