// src/lib/motion.ts
// One place that answers "has this visitor asked for less motion?" for the
// code paths the stylesheet cannot reach: scripted scrolling, videos, and
// decorative animations that would otherwise repeat for ever.

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * The `repeat` value for a decorative loop: endless normally, a single pass
 * for visitors who asked for reduced motion.
 */
export function loopForever(): number {
  return prefersReducedMotion() ? 0 : Infinity
}

/** How scripted scrolling should move: smoothly, or straight there. */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}

/**
 * Classes for a collapsible panel that is closed: out of the tab order and
 * hidden from screen readers, once its closing animation has finished.
 */
export const CLOSED_PANEL = 'invisible [transition:visibility_0s_linear_300ms]'
