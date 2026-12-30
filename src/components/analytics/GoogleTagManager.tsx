// src/components/analytics/GoogleTagManager.tsx
// Loads the tag container only after the visitor has accepted cookies. Until
// then nothing is requested from Google. Must sit inside <ConsentProvider>.
'use client'

import { useEffect } from 'react'
import Script from 'next/script'
import { useConsent } from '@/components/consent/ConsentProvider'
import { consentModeSignals } from '@/lib/consent'

interface GTMProps {
  gtmId: string
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

const GTM_ID_FORMAT = /^GTM-[A-Z0-9]+$/

export function GoogleTagManager({ gtmId }: GTMProps) {
  const { choice } = useConsent()

  // If the container is already running and the choice changes (for example
  // in another tab), tell it straight away.
  useEffect(() => {
    if (typeof window.gtag === 'function') window.gtag('consent', 'update', consentModeSignals(choice))
  }, [choice])

  if (choice !== 'granted' || !GTM_ID_FORMAT.test(gtmId)) return null

  // Consent Mode: everything starts denied, then the visitor's choice is
  // applied, and only then is the container requested.
  return (
    <Script
      id="gtm-script"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `
          window.dataLayer = window.dataLayer || [];
          window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
          window.gtag('consent', 'default', ${JSON.stringify(consentModeSignals(null))});
          window.gtag('consent', 'update', ${JSON.stringify(consentModeSignals('granted'))});
          (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
          new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
          j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
          'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
          })(window,document,'script','dataLayer','${gtmId}');
        `,
      }}
    />
  )
}
