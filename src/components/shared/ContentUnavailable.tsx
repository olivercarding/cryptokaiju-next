// Shown by a route's error boundary when its content could not be loaded.
'use client'

import Header from '@/components/layout/Header'

interface ContentUnavailableProps {
  /** What failed to load, e.g. "the blog". */
  what: string
  reset: () => void
}

export default function ContentUnavailable({ what, reset }: ContentUnavailableProps) {
  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy flex items-center justify-center px-6">
        <div className="text-center max-w-md" role="alert">
          <h1 className="text-white text-3xl font-bold mb-4">We could not load {what}</h1>
          <p className="text-white/70 mb-8">This is usually temporary. Please try again in a moment.</p>
          <button
            onClick={reset}
            className="bg-kaiju-pink text-white font-bold px-6 py-3 rounded-xl hover:bg-kaiju-red transition-colors"
          >
            Try again
          </button>
        </div>
      </main>
    </>
  )
}
