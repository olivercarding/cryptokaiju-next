// src/lib/hooks/useShare.ts
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface ShareDetails {
  title: string
  text?: string
  /** Defaults to the address of the page being viewed. */
  url?: string
}

const NOTICE_MS = 3000

/**
 * Sharing a page: the device's share sheet where there is one, otherwise the
 * link is copied. `notice` is a short message to show next to the button
 * ("Link copied"); it clears itself. Nothing is reported when the visitor
 * simply closes the share sheet.
 */
export function useShare() {
  const [notice, setNotice] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const show = useCallback((message: string) => {
    clearTimeout(timer.current)
    setNotice(message)
    timer.current = setTimeout(() => setNotice(null), NOTICE_MS)
  }, [])

  const share = useCallback(
    async ({ title, text, url }: ShareDetails) => {
      const link = new URL(url ?? window.location.href, window.location.href).toString()

      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text, url: link })
          return
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return
          // Anything else: fall back to copying the link.
        }
      }

      try {
        await navigator.clipboard.writeText(link)
        show('Link copied')
      } catch {
        show('Could not copy the link')
      }
    },
    [show]
  )

  return { share, notice }
}
