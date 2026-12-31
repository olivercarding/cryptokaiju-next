// src/lib/server/ipfsGateways.ts
// Fetches one IPFS file for the site's proxy route, from whichever gateway has
// it first. Only images and JSON are returned.
import { classifyIpfsContentType } from '@/lib/server/proxyRules'

// The project's own gateway first. It answers in under a second when it has a
// file and takes about ten seconds to say it does not, so the public gateways
// are asked alongside it once it has been slow for HEAD_START_MS, instead of
// one after another (which made a missing file take over twenty seconds).
export interface Gateway {
  url: string
  timeoutMs: number
}

export const GATEWAYS: Gateway[] = [
  { url: 'https://cryptokaiju.mypinata.cloud/ipfs', timeoutMs: 6000 },
  { url: 'https://gateway.pinata.cloud/ipfs', timeoutMs: 8000 },
  { url: 'https://ipfs.io/ipfs', timeoutMs: 8000 },
]
export const HEAD_START_MS = 1200

const MAX_IMAGE_BYTES = 20 * 1024 * 1024
const MAX_JSON_BYTES = 1024 * 1024

export interface Fetched {
  body: ArrayBuffer
  contentType: string
}

async function fetchFromGateway(
  gateway: Gateway,
  ipfsPath: string,
  stop: AbortSignal
): Promise<Fetched | 'unsupported' | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), gateway.timeoutMs)
  const onStop = () => controller.abort()
  stop.addEventListener('abort', onStop)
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
    stop.removeEventListener('abort', onStop)
  }
}

/**
 * The file from whichever gateway has it first. The first gateway gets a head
 * start; the rest are asked together once it fails or the head start runs out.
 */
export function fetchFromGateways(
  ipfsPath: string,
  gateways: ReadonlyArray<Gateway> = GATEWAYS,
  headStartMs: number = HEAD_START_MS
): Promise<Fetched | 'unsupported' | null> {
  return new Promise(resolve => {
    const stop = new AbortController()
    let settled = false
    let finished = 0
    let othersStarted = false
    let sawUnsupported = false

    const finish = (result: Fetched | 'unsupported' | null) => {
      if (settled) return
      settled = true
      clearTimeout(headStart)
      stop.abort()
      resolve(result)
    }
    const ask = (gateway: Gateway) => {
      fetchFromGateway(gateway, ipfsPath, stop.signal).then(result => {
        finished++
        if (result && result !== 'unsupported') return finish(result)
        if (result === 'unsupported') sawUnsupported = true
        if (finished === gateways.length) return finish(sawUnsupported ? 'unsupported' : null)
        startOthers()
      })
    }
    const startOthers = () => {
      if (settled || othersStarted) return
      othersStarted = true
      gateways.slice(1).forEach(ask)
    }
    const headStart = setTimeout(startOthers, headStartMs)

    if (gateways.length === 0) finish(null)
    else ask(gateways[0])
  })
}
