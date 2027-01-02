// src/app/api/admin/session/route.ts
// Signing in to the batch admin page with an approved wallet.
//   GET     is this browser signed in?
//   POST    { action: 'challenge', address }                     → a message to sign
//           { action: 'login', address, message, token, signature } → signed in
//   DELETE  sign out

import { NextRequest } from 'next/server'
import { verifyEOASignature } from 'thirdweb/auth'
import {
  SESSION_COOKIE,
  SESSION_SECONDS,
  adminConfigured,
  createChallenge,
  createSession,
  isAdminWallet,
  isLiveChallenge,
  readSession,
} from '@/lib/server/adminAuth'
import { adminJson, isSameOrigin, readJsonBody, requestHost } from '@/lib/server/adminRequest'
import { getClientKey, isRateLimited } from '@/lib/server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const REFUSED = 'Sign-in was not accepted for this wallet.'
const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/

export async function GET(request: NextRequest) {
  const session = readSession(request.cookies.get(SESSION_COOKIE)?.value)
  return adminJson({ configured: adminConfigured(), signedIn: session !== null, address: session?.address ?? null })
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return adminJson({ error: 'Not allowed' }, 403)
  if (isRateLimited(`admin-session:${getClientKey(request.headers)}`, 10, 60_000)) {
    return adminJson({ error: 'Too many attempts. Wait a minute and try again.' }, 429)
  }
  if (!adminConfigured()) return adminJson({ error: 'The admin page is not set up.' }, 503)

  const read = await readJsonBody(request, 4000)
  if (!('body' in read)) return read
  const { action, address, message, token, signature } = (read.body ?? {}) as Record<string, unknown>
  if (typeof address !== 'string' || !ADDRESS.test(address)) return adminJson({ error: 'Invalid request' }, 400)
  const host = requestHost(request)

  if (action === 'challenge') {
    // Issued for any address: whether it is approved is only decided at login.
    const challenge = createChallenge(address, host)
    return challenge ? adminJson(challenge) : adminJson({ error: 'The admin page is not set up.' }, 503)
  }

  if (action === 'login') {
    if (typeof message !== 'string' || typeof token !== 'string' || typeof signature !== 'string' || !SIGNATURE.test(signature)) {
      return adminJson({ error: REFUSED }, 401)
    }
    if (!isLiveChallenge({ message, token }, address, host) || !isAdminWallet(address)) return adminJson({ error: REFUSED }, 401)
    let signed = false
    try {
      signed = await verifyEOASignature({ message, signature: signature as `0x${string}`, address })
    } catch {
      signed = false
    }
    const session = signed ? createSession(address) : null
    if (!session) return adminJson({ error: REFUSED }, 401)

    const response = adminJson({ signedIn: true, address: address.toLowerCase() })
    response.cookies.set(SESSION_COOKIE, session, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: SESSION_SECONDS,
    })
    return response
  }

  return adminJson({ error: 'Invalid request' }, 400)
}

export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) return adminJson({ error: 'Not allowed' }, 403)
  const response = adminJson({ signedIn: false })
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 })
  return response
}
