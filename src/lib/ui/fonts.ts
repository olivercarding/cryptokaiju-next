// src/lib/ui/fonts.ts
// CryptoKaiju design system typography.
// Display: Bricolage Grotesque (characterful sans, not the default AI serif).
// Body: IBM Plex Sans. Labels / data: IBM Plex Mono.
// Apply all three `.variable` classNames on the `.ck` root of a page.
import { Bricolage_Grotesque, IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google'

export const display = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-bricolage',
  display: 'swap',
})

export const body = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-plex',
  display: 'swap',
})

export const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono',
  display: 'swap',
})
