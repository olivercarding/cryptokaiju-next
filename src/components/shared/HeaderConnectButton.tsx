// src/components/shared/HeaderConnectButton.tsx
'use client'

// The header's wallet button. Without a wallet project ID there is nothing to
// connect to: the pages that need a wallet explain this themselves, and the
// header simply has no button.
import SharedConnectButton from '@/components/shared/SharedConnectButton'

export default function HeaderConnectButton() {
  return <SharedConnectButton variant="header" />
}
