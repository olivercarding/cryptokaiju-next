'use client'

import ContentUnavailable from '@/components/shared/ContentUnavailable'

export default function BlogError({ reset }: { error: Error; reset: () => void }) {
  return <ContentUnavailable what="the blog" reset={reset} />
}
