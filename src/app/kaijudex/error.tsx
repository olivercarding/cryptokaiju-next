'use client'

import ContentUnavailable from '@/components/shared/ContentUnavailable'

export default function KaijudexError({ reset }: { error: Error; reset: () => void }) {
  return <ContentUnavailable what="the Kaijudex" reset={reset} />
}
