// src/components/shared/HeaderConnectButton.tsx
'use client'

// The header's wallet button. The wallet interface is by far the largest piece
// of JavaScript on the site, and most visitors never open it, so it is not
// part of the page. Until it is needed this shows a plain button that looks
// the same. The real one is loaded:
//   - straight away on the pages about the visitor's wallet,
//   - straight away when this browser has a wallet connection to restore,
//   - otherwise when the visitor points at, focuses or presses the button.
// The plain button stays until the real one is on the page, so there is never
// a gap. A press made before then is not lost: the connect window opens as
// soon as it is ready. Keyboard focus is carried across the same way.
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { browserStorage } from '@/lib/shippingClaims'
import { walletConfigured } from '@/lib/walletConfig'
import { hasStoredWalletConnection, isWalletPage } from '@/lib/walletSession'

const LazyConnectButton = dynamic(
  () =>
    import('@/components/shared/SharedConnectButton').then(({ default: ConnectButton }) => {
      // Tells the header, before the browser paints, that the real button is on the page.
      function LoadedConnectButton({ onMounted }: { onMounted: () => void }) {
        useLayoutEffect(onMounted, [onMounted])
        return <ConnectButton variant="header" />
      }
      return LoadedConnectButton
    }),
  { ssr: false },
)

/** How long to wait for the real button to accept a press it was owed. */
const HANDOVER_LIMIT_MS = 5000

export default function HeaderConnectButton() {
  const pathname = usePathname()
  const [wanted, setWanted] = useState(false)
  const [ready, setReady] = useState(false)
  const [pressed, setPressed] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const standIn = useRef<HTMLButtonElement>(null)
  const owed = useRef<'press' | 'focus' | null>(null)

  useEffect(() => {
    if (isWalletPage(pathname) || hasStoredWalletConnection(browserStorage())) setWanted(true)
  }, [pathname])

  const load = useCallback(() => setWanted(true), [])

  // Runs while the stand-in is still on the page, so this can see whether it has focus.
  const onMounted = useCallback(() => {
    if (owed.current !== 'press' && document.activeElement === standIn.current) owed.current = 'focus'
    setReady(true)
  }, [])

  // Hand the press, or the keyboard focus, over to the real button once it can take it.
  useEffect(() => {
    if (!ready || !owed.current) return
    const started = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    const handOver = () => {
      const button = container.current?.querySelector<HTMLButtonElement>('button')
      const usable = button && !button.disabled && button.getAttribute('data-is-loading') !== 'true'
      if (usable) {
        if (owed.current === 'press') button.click()
        else button.focus()
        owed.current = null
        setPressed(false)
      } else if (Date.now() - started < HANDOVER_LIMIT_MS) {
        timer = setTimeout(handOver, 50)
      } else {
        owed.current = null
        setPressed(false)
      }
    }
    handOver()
    return () => clearTimeout(timer)
  }, [ready])

  // Without a wallet client ID there is nothing to connect to. The pages that
  // need a wallet explain this themselves; the header simply has no button.
  if (!walletConfigured) return null

  return (
    <div ref={container}>
      {wanted && <LazyConnectButton onMounted={onMounted} />}
      {!ready && (
        <button
          ref={standIn}
          type="button"
          data-connect-wallet
          className="connect-button-standin"
          aria-busy={pressed || undefined}
          onPointerEnter={load}
          onFocus={load}
          onTouchStart={load}
          onClick={() => {
            owed.current = 'press'
            setPressed(true)
            load()
          }}
        >
          {pressed ? 'Connecting…' : 'Connect'}
        </button>
      )}
    </div>
  )
}
