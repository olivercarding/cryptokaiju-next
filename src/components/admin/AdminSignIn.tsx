// src/components/admin/AdminSignIn.tsx
'use client'

// The only thing a visitor who is not signed in sees on the admin page:
// connect a wallet, then sign a message to prove it is one of the approved
// wallets. The signature is checked on the server; nothing here decides who
// gets in.
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useActiveAccount } from 'thirdweb/react'

const SharedConnectButton = dynamic(() => import('@/components/shared/SharedConnectButton'), { ssr: false })

async function post<T>(body: unknown): Promise<T> {
  const response = await fetch('/api/admin/session/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !data) throw new Error(data?.error ?? 'Sign-in is unavailable right now.')
  return data
}

export default function AdminSignIn({ configured }: { configured: boolean }) {
  const account = useActiveAccount()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!configured) {
    return (
      <p role="status" className="rounded-2xl border border-gray-200 bg-white p-6 text-gray-700">
        This page is not set up yet.
      </p>
    )
  }

  const signIn = async () => {
    if (!account) return
    setBusy(true)
    setError(null)
    try {
      const challenge = await post<{ message: string; token: string }>({ action: 'challenge', address: account.address })
      const signature = await account.signMessage({ message: challenge.message })
      await post({ action: 'login', address: account.address, message: challenge.message, token: challenge.token, signature })
      router.refresh()
    } catch (reason) {
      const text = reason instanceof Error ? reason.message : ''
      setError(/reject|denied|cancel/i.test(text) ? 'The signature request was cancelled.' : text || 'Sign-in was not accepted for this wallet.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6">
      <h2 className="mb-2 text-xl font-bold text-kaiju-navy">Sign in</h2>
      <p className="mb-6 text-gray-700">
        Connect an approved wallet, then sign the message it shows. Signing is free and sends no transaction.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <SharedConnectButton label="Connect wallet" />
        <button
          type="button"
          onClick={signIn}
          disabled={!account || busy}
          className="rounded-xl bg-kaiju-navy px-5 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Waiting for your wallet…' : 'Sign in'}
        </button>
      </div>
      <p role="alert" className="mt-4 min-h-6 text-red-700">
        {error}
      </p>
    </div>
  )
}
