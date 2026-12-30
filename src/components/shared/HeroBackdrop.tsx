// src/components/shared/HeroBackdrop.tsx
'use client'

// The moving glow and drifting dots behind every dark page header. It is
// decoration only: hidden from screen readers and never in the way of clicks.

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { loopForever, prefersReducedMotion } from '@/lib/motion'
import { makeParticles, type Particle } from '@/lib/particles'

interface HeroBackdropProps {
  /** How many drifting dots to show. 0 for none. */
  particles?: number
  /** The second glow, top right. Short text pages leave it out. */
  secondGlow?: boolean
}

export default function HeroBackdrop({ particles = 15, secondGlow = true }: HeroBackdropProps) {
  // Positions are random, so they are chosen once, in the browser, after the
  // page has loaded. Choosing them while rendering would give the server and
  // the browser different pages, and move every dot on each re-render.
  const [dots, setDots] = useState<Particle[]>([])

  useEffect(() => {
    if (particles <= 0 || prefersReducedMotion()) return
    setDots(makeParticles(particles))
  }, [particles])

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <motion.div
        className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_20%_50%,theme(colors.kaiju-pink/20)_0%,transparent_50%)]"
        animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
        transition={{ duration: 8, repeat: loopForever() }}
      />
      {secondGlow && (
        <motion.div
          className="absolute top-0 right-0 w-full h-full bg-[radial-gradient(circle_at_80%_30%,theme(colors.kaiju-purple-light/30)_0%,transparent_50%)]"
          animate={{ scale: [1.2, 1, 1.2], opacity: [0.4, 0.2, 0.4] }}
          transition={{ duration: 10, repeat: loopForever(), delay: 2 }}
        />
      )}

      {dots.map((dot, index) => (
        <motion.div
          key={index}
          className="absolute w-1 h-1 bg-kaiju-pink rounded-full opacity-60"
          style={{ left: dot.left, top: dot.top }}
          animate={{ y: [0, -100, 0], opacity: [0, 1, 0], scale: [0, 1, 0] }}
          transition={{ duration: dot.duration, repeat: loopForever(), delay: dot.delay }}
        />
      ))}
    </div>
  )
}
