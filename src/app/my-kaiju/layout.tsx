// src/app/my-kaiju/layout.tsx
// The page itself runs in the browser, so its title and description are set here.
import type { ReactNode } from 'react'
import { generatePageMetadata } from '@/lib/seo'

export const metadata = generatePageMetadata('/my-kaiju')

export default function MyKaijuLayout({ children }: { children: ReactNode }) {
  return children
}
