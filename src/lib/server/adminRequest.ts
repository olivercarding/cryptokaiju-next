// src/lib/server/adminRequest.ts
// Shared by the admin API routes: every one of them answers only a signed-in,
// approved wallet, and changes nothing for a request that did not come from
// this site's own pages. Server only.

import { NextRequest, NextResponse } from 'next/server'
import { SESSION_COOKIE, readSession } from './adminAuth'
import { getClientKey, isRateLimited } from './rateLimit'

export function adminJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

/** The site address the request was sent to, as the browser names it. */
export function requestHost(request: NextRequest): string {
  return request.headers.get('host') ?? request.nextUrl.host
}

/** A browser sends the page's origin with every request that can change something. */
export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host === requestHost(request)
  } catch {
    return false
  }
}

export interface AdminCaller {
  address: string
}

/**
 * The signed-in wallet, or the refusal to send back. `limit` is how many
 * requests a minute one caller may make to this route.
 */
export function requireAdmin(request: NextRequest, route: string, limit: number): AdminCaller | NextResponse {
  if (request.method !== 'GET' && !isSameOrigin(request)) return adminJson({ error: 'Not allowed' }, 403)
  const session = readSession(request.cookies.get(SESSION_COOKIE)?.value)
  if (!session) return adminJson({ error: 'Sign in with an approved wallet first.' }, 401)
  if (isRateLimited(`admin-${route}:${getClientKey(request.headers)}`, limit, 60_000)) {
    return adminJson({ error: 'Too many requests. Wait a minute and try again.' }, 429)
  }
  return session
}

/** The request body as JSON, or the refusal to send back. */
export async function readJsonBody(request: NextRequest, maxBytes: number): Promise<{ body: unknown } | NextResponse> {
  try {
    const raw = await request.text()
    if (raw.length > maxBytes) return adminJson({ error: 'Request too large' }, 413)
    return { body: JSON.parse(raw) }
  } catch {
    return adminJson({ error: 'Invalid request body' }, 400)
  }
}
