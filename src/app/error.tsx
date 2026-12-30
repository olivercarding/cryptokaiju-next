// src/app/error.tsx
// Shown when any page fails while it is being put together, unless that part
// of the site has a more specific message of its own (the blog, the Kaijudex
// and the token pages do). The rest of the site keeps working.
'use client'

import { useEffect } from 'react'
import ContentUnavailable from '@/components/shared/ContentUnavailable'

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Page error:', error)
  }, [error])

  return <ContentUnavailable what="this page" reset={reset} />
}
