// src/components/home/CTASection.tsx
'use client'

import { motion } from 'framer-motion'

interface CTASectionProps {
  title?: string
  subtitle?: string
  buttonText?: string
  /** Figures to show above the button. Pass only values that were read live. */
  stats?: Array<{ label: string; value: string }>
  onAction?: () => void
  variant?: 'mystery' | 'standard'
}

export default function CTASection({
  title = "Ready to Discover Your Kaiju?",
  subtitle = "Every mystery box is a surprise. Will you uncover a rare vinyl figure or a cuddly plush companion?",
  buttonText = "Open Mystery Box",
  stats = [],
  onAction,
  variant = 'mystery'
}: CTASectionProps) {
  
  const variantStyles = {
    mystery: {
      background: 'bg-kaiju-gradient',
      textColor: 'text-white',
      buttonStyle: 'bg-white text-kaiju-pink'
    },
    standard: {
      background: 'bg-kaiju-navy',
      textColor: 'text-white',
      buttonStyle: 'bg-kaiju-pink text-white'
    }
  }

  const styles = variantStyles[variant]

  return (
    <section className={`py-24 px-6 ${styles.background} ${styles.textColor}`}>
      <div className="max-w-3xl mx-auto text-center">
        <h2 className="text-3xl sm:text-4xl font-bold mb-8">
          {title}
        </h2>
        <p className="mb-10 text-white/90 max-w-xl mx-auto">
          {subtitle}
        </p>
        
        {stats.length > 0 && (
          <div className="bg-white/10 backdrop-blur-sm p-8 rounded-2xl mb-10">
            <div className="flex justify-center gap-12 md:gap-24">
              {stats.map(stat => (
                <div key={stat.label} className="text-center">
                  <p className="text-white/80 text-sm mb-1">{stat.label}</p>
                  <p className="text-2xl font-bold">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={onAction}
          className={`px-10 py-4 rounded-full ${styles.buttonStyle} font-semibold shadow-xl`}
        >
          {buttonText}
        </motion.button>
      </div>
    </section>
  )
}