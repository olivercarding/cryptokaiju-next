// Reopens the cookie banner so a visitor can change their choice.
'use client'

import { useConsent } from './ConsentProvider'

export default function CookieSettingsButton({ className, children }: { className?: string; children?: React.ReactNode }) {
  const { openSettings } = useConsent()
  return (
    <button type="button" onClick={openSettings} className={className}>
      {children ?? 'Cookie settings'}
    </button>
  )
}
