// src/components/consent/ConsentProvider.tsx
// Holds the visitor's cookie choice and shows the banner that asks for it.
'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  CONSENT_STORAGE_KEY,
  cookieDomains,
  readConsent,
  trackingCookieNames,
  writeConsent,
  type ConsentChoice,
} from '@/lib/consent'
import ConsentBanner from './ConsentBanner'

interface ConsentContextValue {
  /** null until the visitor has chosen (and during the first render). */
  choice: ConsentChoice | null
  /** Reopens the banner so the choice can be changed. */
  openSettings: () => void
}

const ConsentContext = createContext<ConsentContextValue>({ choice: null, openSettings: () => {} })

export function useConsent(): ConsentContextValue {
  return useContext(ConsentContext)
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Best effort: removes measurement and advertising cookies set on this site's domains. */
function clearTrackingCookies() {
  const domains = cookieDomains(window.location.hostname)
  for (const name of trackingCookieNames(document.cookie)) {
    document.cookie = `${name}=; Max-Age=0; path=/`
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}`
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${domain}`
    }
  }
}

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoice] = useState<ConsentChoice | null>(null)
  const [ready, setReady] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    setChoice(readConsent(browserStorage()))
    setReady(true)

    // Keep tabs in step when the choice is changed in another one.
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === CONSENT_STORAGE_KEY) setChoice(readConsent(browserStorage()))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const decide = useCallback(
    (next: ConsentChoice) => {
      const withdrawing = choice === 'granted' && next === 'denied'
      writeConsent(browserStorage(), next)
      setChoice(next)
      setSettingsOpen(false)

      if (withdrawing) {
        // Scripts that already loaded cannot be unloaded, so remove their
        // cookies and start the page again without them.
        clearTrackingCookies()
        window.location.reload()
      }
    },
    [choice]
  )

  const value = useMemo(() => ({ choice, openSettings: () => setSettingsOpen(true) }), [choice])
  const showBanner = ready && (choice === null || settingsOpen)

  return (
    <ConsentContext.Provider value={value}>
      {children}
      {showBanner && (
        <ConsentBanner
          current={choice}
          onAccept={() => decide('granted')}
          onReject={() => decide('denied')}
          onClose={settingsOpen && choice !== null ? () => setSettingsOpen(false) : undefined}
        />
      )}
    </ConsentContext.Provider>
  )
}
