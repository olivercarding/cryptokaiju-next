// src/app/api/ipfs/[...path]/route.ts
// Serves CryptoKaiju images and metadata from IPFS through our gateways.
// Only images and JSON are returned; everything else is refused. Responses
// are cached by the CDN and browser (IPFS content never changes for a given CID).

import { NextRequest, NextResponse } from 'next/server'
import { fetchFromGateways } from '@/lib/server/ipfsGateways'
import { resolveIpfsPath } from '@/lib/server/proxyRules'

export const maxDuration = 30

const SUCCESS_CACHE = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400'
const FAILURE_CACHE = 'public, max-age=60, s-maxage=60'
// A file no gateway has is not asked for again by every visitor for five minutes.
const MISSING_CACHE = 'public, max-age=60, s-maxage=300'

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  // If a file is ever opened directly, it runs with no scripts and no origin.
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const ipfsPath = resolveIpfsPath(path ?? [])
  if (!ipfsPath) {
    return NextResponse.json({ error: 'Invalid IPFS path' }, { status: 400, headers: { ...BASE_HEADERS, 'Cache-Control': FAILURE_CACHE } })
  }

  const result = await fetchFromGateways(ipfsPath)
  if (result === 'unsupported') {
    return NextResponse.json(
      { error: 'Unsupported content type' },
      { status: 415, headers: { ...BASE_HEADERS, 'Cache-Control': FAILURE_CACHE } }
    )
  }
  if (result) {
    return new NextResponse(result.body, {
      status: 200,
      headers: {
        ...BASE_HEADERS,
        'Content-Type': result.contentType,
        'Content-Length': String(result.body.byteLength),
        'Cache-Control': SUCCESS_CACHE,
      },
    })
  }

  console.error('[ipfs] all gateways failed')

  // Images fall back to the placeholder so cards do not show a broken image.
  if (/\.(png|jpe?g|gif|svg|webp|avif)$/i.test(ipfsPath)) {
    const response = NextResponse.redirect(new URL('/images/placeholder-kaiju.png', request.url), 302)
    response.headers.set('Cache-Control', MISSING_CACHE)
    return response
  }

  return NextResponse.json(
    { error: 'IPFS content is currently unavailable' },
    { status: 404, headers: { ...BASE_HEADERS, 'Cache-Control': MISSING_CACHE } }
  )
}
