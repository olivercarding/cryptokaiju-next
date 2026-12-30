// src/lib/focusTrap.ts
// The keyboard rules of a modal dialog, kept free of React so they can be
// tested: which elements Tab can reach, and where Tab goes from the edges.

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Where focus should go when Tab is pressed inside a dialog, or null to let
 * the browser move it. `count` is the number of focusable elements, `index`
 * the position of the focused one (-1 when focus is on none of them, such as
 * the dialog itself).
 */
export function nextTrapIndex(count: number, index: number, backwards: boolean): number | null {
  if (count === 0) return null
  if (backwards) return index <= 0 ? count - 1 : null
  return index === -1 ? 0 : index === count - 1 ? 0 : null
}
