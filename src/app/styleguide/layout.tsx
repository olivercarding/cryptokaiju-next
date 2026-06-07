// src/app/styleguide/layout.tsx
// Wraps the styleguide in the `.ck` design-system root and loads its fonts.
// Importing tokens.css here keeps the system self-contained; it is .ck-scoped
// so it does not affect any other page.
import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import '@/components/ui/tokens.css'
import { display, body, mono } from '@/lib/ui/fonts'

export const metadata: Metadata = {
  title: 'Design system | CryptoKaiju',
  robots: { index: false, follow: false },
}

export default function StyleguideLayout({ children }: { children: ReactNode }) {
  return <div className={`ck ${display.variable} ${body.variable} ${mono.variable} min-h-screen`}>{children}</div>
}
