// src/lib/hooks/useVideoFormat.ts
'use client'

// Safari plays WebM but ignores its transparency, so it is given the MP4
// version of an animation, which has the background painted in.
import { useMemo } from 'react'

function detectSafari(userAgent: string): boolean {
  // Real Safari names itself "Safari" and none of the other brands below.
  // Chromium and Firefox on iOS and macOS add "CriOS", "FxiOS", "Chrome" and so on.
  return /Safari/i.test(userAgent) && !/Chrome|CriOS|FxiOS|Edg|OPR|Opera/i.test(userAgent)
}

export function useVideoFormat() {
  const isSafari = useMemo(
    () => (typeof navigator === 'undefined' ? false : detectSafari(navigator.userAgent)),
    [],
  )
  return { isSafari }
}
