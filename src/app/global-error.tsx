// src/app/global-error.tsx
// The last resort: shown when the site's own frame (header, providers) fails.
// It replaces the whole document, so it carries its own markup and styles and
// depends on nothing else in the site.
'use client'

import { useEffect } from 'react'

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Site error:', error)
  }, [error])

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', background: '#1f2760', color: '#ffffff' }}>
        <main
          role="alert"
          style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center' }}
        >
          <div style={{ maxWidth: 440 }}>
            <h1 style={{ fontSize: 28, margin: '0 0 16px' }}>Something went wrong</h1>
            <p style={{ margin: '0 0 32px', color: '#d6d9e0', lineHeight: 1.5 }}>
              CryptoKaiju could not load. This is usually temporary. Your wallet and anything you have paid for are not
              affected.
            </p>
            <button
              type="button"
              onClick={reset}
              style={{ background: '#d4006f', color: '#ffffff', fontWeight: 700, fontSize: 16, border: 0, borderRadius: 12, padding: '12px 24px', cursor: 'pointer' }}
            >
              Try again
            </button>
            <p style={{ margin: '24px 0 0' }}>
              {/* A full page load on purpose: the site's own navigation may be what failed. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" style={{ color: '#ff8cc6' }}>
                Go to the home page
              </a>
            </p>
          </div>
        </main>
      </body>
    </html>
  )
}
