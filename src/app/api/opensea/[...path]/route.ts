// src/app/api/opensea/[...path]/route.ts
// Forwards the three OpenSea read requests the site makes, with the API key
// kept on the server. Anything else is refused.

import { NextRequest, NextResponse } from 'next/server'
import { resolveOpenSeaPath, resolveOpenSeaQuery } from '@/lib/server/proxyRules'
import { getClientKey, isRateLimited } from '@/lib/server/rateLimit'

export const maxDuration = 30

const OPENSEA_BASE_URL = 'https://api.opensea.io/api/v2'
const REQUEST_TIMEOUT_MS = 20_000

function errorResponse(status: number, error: string, code: string) {
  return NextResponse.json({ error, code }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const upstreamPath = resolveOpenSeaPath(path ?? [])
  if (!upstreamPath) return errorResponse(404, 'Not found', 'NOT_FOUND')

  if (isRateLimited(`opensea:${getClientKey(request.headers)}`, 120, 60_000)) {
    return errorResponse(429, 'Too many requests', 'RATE_LIMITED')
  }

  const apiKey = process.env.OPENSEA_API_KEY
  if (!apiKey) {
    console.error('[opensea] API key is not configured')
    return errorResponse(503, 'Marketplace data is unavailable', 'UNAVAILABLE')
  }

  const query = resolveOpenSeaQuery(new URL(request.url).searchParams).toString()
  const upstreamUrl = `${OPENSEA_BASE_URL}/${upstreamPath}${query ? `?${query}` : ''}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(upstreamUrl, {
      headers: { Accept: 'application/json', 'X-API-KEY': apiKey },
      signal: controller.signal,
      next: { revalidate: 60 },
    })

    if (!response.ok) {
      // Log the status for operators; do not pass upstream detail to the client.
      console.error(`[opensea] upstream ${response.status} for ${upstreamPath.split('/').slice(0, 3).join('/')}`)
      if (response.status === 404) return errorResponse(404, 'Not found', 'NOT_FOUND')
      if (response.status === 429) return errorResponse(429, 'Too many requests', 'RATE_LIMITED')
      return errorResponse(502, 'Marketplace data is unavailable', 'UPSTREAM_ERROR')
    }

    const data = await response.json()
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' },
    })
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'AbortError'
    console.error(`[opensea] ${timedOut ? 'timeout' : 'request failed'}`)
    return errorResponse(timedOut ? 504 : 502, 'Marketplace data is unavailable', timedOut ? 'TIMEOUT' : 'UPSTREAM_ERROR')
  } finally {
    clearTimeout(timer)
  }
}
