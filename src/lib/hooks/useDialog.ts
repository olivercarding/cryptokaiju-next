// src/lib/hooks/useDialog.ts
'use client'

// Makes an element behave as a modal dialog for keyboard and screen-reader
// users: focus moves into it when it opens, Tab stays inside it, Escape closes
// it, the page behind does not scroll, and focus returns to whatever opened it.
import { useEffect, useRef } from 'react'
import { FOCUSABLE_SELECTOR, nextTrapIndex } from '@/lib/focusTrap'

export function useDialog<T extends HTMLElement>(isOpen: boolean, onClose: () => void) {
  const ref = useRef<T>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (!isOpen) return
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.focus()

    const focusable = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        element => element.getClientRects().length > 0,
      )

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        close.current()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusable()
      const target = nextTrapIndex(items.length, items.indexOf(document.activeElement as HTMLElement), event.shiftKey)
      if (items.length === 0) {
        event.preventDefault()
      } else if (target !== null) {
        event.preventDefault()
        items[target].focus()
      }
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.body.style.overflow = previousOverflow
      opener?.focus()
    }
  }, [isOpen])

  return ref
}
