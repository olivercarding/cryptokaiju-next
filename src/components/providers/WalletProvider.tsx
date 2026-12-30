// src/components/providers/WalletProvider.tsx
'use client'

// Wallet state for the whole site. Only the provider is imported here, so the
// wallet interface itself (the connect window, wallet connectors) stays out of
// the JavaScript every page loads; see HeaderConnectButton.
import { ThirdwebProvider } from 'thirdweb/react'

export default function WalletProvider({ children }: { children: React.ReactNode }) {
  return <ThirdwebProvider>{children}</ThirdwebProvider>
}
