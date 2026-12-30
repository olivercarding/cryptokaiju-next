import { describe, expect, it } from 'vitest'
import { FOCUSABLE_SELECTOR, nextTrapIndex } from '@/lib/focusTrap'

describe('focus trap', () => {
  it('wraps forward from the last element to the first', () => {
    expect(nextTrapIndex(3, 2, false)).toBe(0)
  })

  it('wraps backward from the first element to the last', () => {
    expect(nextTrapIndex(3, 0, true)).toBe(2)
  })

  it('leaves movement between elements in the middle to the browser', () => {
    expect(nextTrapIndex(3, 0, false)).toBeNull()
    expect(nextTrapIndex(3, 1, false)).toBeNull()
    expect(nextTrapIndex(3, 1, true)).toBeNull()
    expect(nextTrapIndex(3, 2, true)).toBeNull()
  })

  it('enters the dialog from its container: first going forward, last going backward', () => {
    expect(nextTrapIndex(3, -1, false)).toBe(0)
    expect(nextTrapIndex(3, -1, true)).toBe(2)
  })

  it('keeps focus on a dialog with a single control', () => {
    expect(nextTrapIndex(1, 0, false)).toBe(0)
    expect(nextTrapIndex(1, 0, true)).toBe(0)
  })

  it('has nowhere to send focus in an empty dialog', () => {
    expect(nextTrapIndex(0, -1, false)).toBeNull()
  })

  it('does not count disabled controls or elements removed from the tab order', () => {
    expect(FOCUSABLE_SELECTOR).toContain('button:not([disabled])')
    expect(FOCUSABLE_SELECTOR).toContain('[tabindex]:not([tabindex="-1"])')
  })
})
