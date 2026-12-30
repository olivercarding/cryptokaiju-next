// src/components/consent/ConsentBanner.tsx
// Asks whether measurement and advertising cookies may be used. Both answers
// are equally easy to give, and nothing is loaded until "Accept" is chosen.
'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import type { ConsentChoice } from '@/lib/consent'

interface ConsentBannerProps {
  current: ConsentChoice | null
  onAccept: () => void
  onReject: () => void
  /** Present when the visitor reopened the banner and can leave their choice as it is. */
  onClose?: () => void
}

const buttonClass =
  'flex-1 sm:flex-none min-w-[7.5rem] rounded-lg border-2 border-white px-5 py-2.5 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-kaiju-pink focus-visible:ring-offset-2 focus-visible:ring-offset-kaiju-navy'

export default function ConsentBanner({ current, onAccept, onReject, onClose }: ConsentBannerProps) {
  const rejectRef = useRef<HTMLButtonElement>(null)

  // When reopened from the footer, move focus here so keyboard users land on it.
  useEffect(() => {
    if (onClose) rejectRef.current?.focus()
  }, [onClose])

  return (
    <section
      aria-label="Cookie choices"
      className="fixed inset-x-0 bottom-0 z-[100] p-3 sm:p-4 pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto max-w-3xl rounded-2xl bg-kaiju-navy text-white shadow-2xl border border-white/20 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold">Cookies</h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close without changing my choice"
              className="-mt-1 -mr-1 rounded-lg p-1 text-white/80 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-kaiju-pink"
            >
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="mt-2 text-sm text-white/90 leading-relaxed">
          With your permission we use cookies from Google Analytics and X (Twitter) to measure visits and how our
          adverts perform. They stay off unless you accept, and the site works the same either way.{' '}
          <Link href="/privacy/#cookies" className="underline hover:text-kaiju-pink-light">
            Privacy policy
          </Link>
        </p>

        {current && (
          <p className="mt-2 text-sm text-white/80">
            Your current choice: <strong>{current === 'granted' ? 'accepted' : 'rejected'}</strong>.
            {current === 'granted' && ' If you reject, the page reloads to switch them off.'}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-3">
          <button ref={rejectRef} type="button" onClick={onReject} className={`${buttonClass} bg-transparent hover:bg-white/10`}>
            Reject
          </button>
          <button type="button" onClick={onAccept} className={`${buttonClass} bg-white text-kaiju-navy hover:bg-white/90`}>
            Accept
          </button>
        </div>
      </div>
    </section>
  )
}
