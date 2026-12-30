// src/app/not-found.tsx
// Shown, with a 404 status, for any address the site does not have.
import type { Metadata } from 'next'
import Link from 'next/link'
import Header from '@/components/layout/Header'

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } }

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy flex items-center justify-center px-6">
        <div className="text-center max-w-2xl">
          <h1 className="text-white text-3xl font-bold mb-4">Page not found</h1>
          <p className="text-white/70 mb-8 max-w-md mx-auto">
            There is nothing at this address. It may have moved, or the link may be mistyped.
          </p>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 justify-center">
            <Link href="/" className="bg-kaiju-pink text-white font-bold px-6 py-3 rounded-xl whitespace-nowrap hover:bg-kaiju-red transition-colors">
              Go to the home page
            </Link>
            <Link href="/kaijudex" className="bg-white/10 border border-white/20 text-white font-bold px-6 py-3 rounded-xl whitespace-nowrap hover:bg-white/20 transition-colors">
              Browse the Kaijudex
            </Link>
            <Link href="/nft" className="bg-white/10 border border-white/20 text-white font-bold px-6 py-3 rounded-xl whitespace-nowrap hover:bg-white/20 transition-colors">
              Look up a Kaiju
            </Link>
          </div>
        </div>
      </main>
    </>
  )
}
