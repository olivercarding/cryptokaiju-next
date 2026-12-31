// src/lib/particles.ts
// Random placement for decorative dots. Kept out of the components so that
// nothing random is ever worked out while a page is being rendered: call this
// from an effect, once, and keep the result.

export interface Particle {
  left: string
  top: string
  /** Seconds for one pass. */
  duration: number
  /** Seconds before the first pass. */
  delay: number
  /** Seconds between passes, for effects that pause. */
  pause: number
}

export function makeParticles(count: number, random: () => number = Math.random): Particle[] {
  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => ({
    left: `${(random() * 100).toFixed(2)}%`,
    top: `${(random() * 100).toFixed(2)}%`,
    duration: random() * 3 + 2,
    delay: random() * 2,
    pause: random() * 5,
  }))
}
