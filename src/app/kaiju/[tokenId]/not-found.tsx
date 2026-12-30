// Shown, with a 404 status, for a token that was never minted or was burned.
import Link from 'next/link'
import Header from '@/components/layout/Header'

export default function KaijuNotFound() {
  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy flex items-center justify-center px-6">
        <div className="text-center max-w-md">
          <h1 className="text-white text-3xl font-bold mb-4">Kaiju not found</h1>
          <p className="text-white/70 mb-8">
            There is no CryptoKaiju with this token ID. It may never have been minted, or it may have been burned. If
            it was minted in the last few minutes, check back shortly.
          </p>
          <Link
            href="/kaijudex"
            className="inline-flex items-center gap-2 bg-kaiju-pink text-white font-bold px-6 py-3 rounded-xl hover:bg-kaiju-red transition-colors"
          >
            Browse the Kaijudex
          </Link>
        </div>
      </main>
    </>
  )
}
