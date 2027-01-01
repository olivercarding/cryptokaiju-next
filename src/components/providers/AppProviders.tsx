// src/components/providers/AppProviders.tsx
'use client'

// Site-wide client context.
// - Wallet state. Only the small piece that decides when to load the wallet
//   library is here; the library itself stays out of the JavaScript every
//   page loads (see src/lib/wallet/store.ts).
// - Motion. Movement in animations is switched off for visitors whose device
//   asks for reduced motion.
import { MotionConfig } from 'framer-motion'
import WalletBoot from '@/components/providers/WalletBoot'

export default function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <WalletBoot />
      {children}
    </MotionConfig>
  )
}
