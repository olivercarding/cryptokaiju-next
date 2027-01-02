// src/app/admin/batch/page.tsx
// Setting up a new batch of Kaiju without the command line. The tool is sent
// only to a browser that has signed in with one of the approved wallets
// (ADMIN_WALLETS); everyone else gets the sign-in box and nothing more. Each
// API route it uses checks the same thing again.
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import Header from '@/components/layout/Header'
import AdminSignIn from '@/components/admin/AdminSignIn'
import BatchTool from '@/components/admin/BatchTool'
import { generatePageMetadata } from '@/lib/seo'
import { SESSION_COOKIE, adminConfigured, readSession } from '@/lib/server/adminAuth'

export const metadata: Metadata = generatePageMetadata('/admin/batch')
export const dynamic = 'force-dynamic'

export default async function BatchAdminPage() {
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value)

  return (
    <>
      <Header />

      <main id="main-content" tabIndex={-1} className="min-h-screen bg-gray-50 pb-24 pt-32 text-kaiju-navy lg:pt-40">
        <div className="mx-auto max-w-5xl px-6">
          <h1 className="mb-2 text-3xl font-bold text-kaiju-navy">Batch admin</h1>
          <p className="mb-8 text-gray-700">Set up a new release of Kaiju: check the spreadsheet, publish it, and point the mint contract at it.</p>
          {session ? <BatchTool signedInAs={session.address} /> : <AdminSignIn configured={adminConfigured()} />}
        </div>
      </main>
    </>
  )
}
