// src/app/api/ipfs/[...path]/route.ts
// Serves CryptoKaiju images and metadata from IPFS through our gateways.
// Only images and JSON are returned; everything else is refused. Responses
// are cached by the CDN and browser (IPFS content never changes for a given CID).

import { NextRequest, NextResponse } from 'next/server'
import { classifyIpfsContentType, resolveIpfsPath } from '@/lib/server/proxyRules'

export const maxDuration = 30

const GATEWAYS = [
  { url: 'https://cryptokaiju.mypinata.cloud/ipfs', timeoutMs: 6000 },
  { url: 'https://gateway.pinata.cloud/ipfs', timeoutMs: 8000 },
  { url: 'https://ipfs.io/ipfs', timeoutMs: 8000 },
]

const MAX_IMAGE_BYTES = 20 * 1024 * 1024
const MAX_JSON_BYTES = 1024 * 1024

const SUCCESS_CACHE = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400'
const FAILURE_CACHE = 'public, max-age=60, s-maxage=60'

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  // If a file is ever opened directly, it runs with no scripts and no origin.
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
}

interface Fetched {
  body: ArrayBuffer
  contentType: string
}

async function fetchFromGateway(gateway: (typeof GATEWAYS)[number], ipfsPath: string): Promise<Fetched | 'unsupported' | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), gateway.timeoutMs)
  try {
    const response = await fetch(`${gateway.url}/${ipfsPath}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json, image/*' },
      redirect: 'follow',
      // Keep a fetched file (IPFS content never changes for a given CID).
      // Next.js 14 did this by default; from 15 it has to be asked for.
      cache: 'force-cache',
    })
    if (!response.ok) return null

    const kind = classifyIpfsContentType(response.headers.get('content-type'))
    const declaredLength = Number(response.headers.get('content-length') ?? '0')
    const limit = kind === 'image' || kind === 'svg' ? MAX_IMAGE_BYTES : MAX_JSON_BYTES
    if (declaredLength > limit) return 'unsupported'

    const body = await response.arrayBuffer()
    if (body.byteLength > limit) return 'unsupported'

    if (kind === 'image') {
      return { body, contentType: response.headers.get('content-type')!.split(';')[0].trim() }
    }
    if (kind === 'svg') {
      return { body, contentType: 'image/svg+xml' }
    }

    // JSON, or a metadata file the gateway served without a JSON content type:
    // accept it only if it really parses as JSON.
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(body)
      const parsed = JSON.parse(text)
      if (parsed === null || typeof parsed !== 'object') return 'unsupported'
      return { body: new TextEncoder().encode(JSON.stringify(parsed)).buffer as ArrayBuffer, contentType: 'application/json' }
    } catch {
      return 'unsupported'
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const ipfsPath = resolveIpfsPath(path ?? [])
  if (!ipfsPath) {
    return NextResponse.json({ error: 'Invalid IPFS path' }, { status: 400, headers: { ...BASE_HEADERS, 'Cache-Control': FAILURE_CACHE } })
  }

  for (const gateway of GATEWAYS) {
    const result = await fetchFromGateway(gateway, ipfsPath)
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
  }

  console.error('[ipfs] all gateways failed')

  // Images fall back to the placeholder so cards do not show a broken image.
  if (/\.(png|jpe?g|gif|svg|webp|avif)$/i.test(ipfsPath)) {
    const response = NextResponse.redirect(new URL('/images/placeholder-kaiju.png', request.url), 302)
    response.headers.set('Cache-Control', FAILURE_CACHE)
    return response
  }

  return NextResponse.json(
    { error: 'IPFS content is currently unavailable' },
    { status: 404, headers: { ...BASE_HEADERS, 'Cache-Control': FAILURE_CACHE } }
  )
}
