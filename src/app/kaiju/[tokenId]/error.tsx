// Shown when a token could not be read (blockchain or network trouble). This
// is deliberately different from "not found": the Kaiju may well exist.
'use client'

import Link from 'next/link'
import Header from '@/components/layout/Header'

export default function KaijuError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy flex items-center justify-center px-6">
        <div className="text-center max-w-md" role="alert">
          <h1 className="text-white text-3xl font-bold mb-4">We could not load this Kaiju</h1>
          <p className="text-white/70 mb-8">
            The blockchain could not be reached just now. This is usually temporary.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={reset}
              className="bg-kaiju-pink text-white font-bold px-6 py-3 rounded-xl hover:bg-kaiju-red transition-colors"
            >
              Try again
            </button>
            <Link
              href="/kaijudex"
              className="bg-white/10 border border-white/20 text-white font-bold px-6 py-3 rounded-xl hover:bg-white/20 transition-colors"
            >
              Browse the Kaijudex
            </Link>
          </div>
        </div>
      </main>
    </>
  )
}
