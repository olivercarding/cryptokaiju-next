// src/components/providers/AppProviders.tsx
'use client'

// Site-wide client context.
// - Wallet state. Only the provider is imported here, so the wallet interface
//   itself (the connect window, wallet connectors) stays out of the JavaScript
//   every page loads; see HeaderConnectButton.
// - Motion. Movement in animations is switched off for visitors whose device
//   asks for reduced motion.
import { MotionConfig } from 'framer-motion'
import { ThirdwebProvider } from 'thirdweb/react'

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThirdwebProvider>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ThirdwebProvider>
  )
}
