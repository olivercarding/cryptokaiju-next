// src/app/api/chain/read/route.ts
// Reads from Ethereum for the site's own pages: Kaiju lookups, the fresh mint
// price before a mint, and the receipt of a mint transaction. It goes through
// the project's own connection with public nodes as fallback, so these pages
// do not depend on the wallet provider. See src/lib/server/chainApi.ts for
// exactly what can be asked.

import { NextRequest, NextResponse } from 'next/server'
import { MAX_BODY_BYTES, parseChainReadRequest, runChainRead } from '@/lib/server/chainApi'
import { RpcUnavailableError } from '@/lib/server/ethRpc'
import { getClientKey, isRateLimited } from '@/lib/server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const headers = { 'Cache-Control': 'no-store' }
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })

export async function POST(request: NextRequest) {
  if (isRateLimited(`chain-read:${getClientKey(request.headers)}`, 90, 60_000)) {
    return reply({ error: 'too_many_requests' }, 429)
  }

  let body: unknown
  try {
    const text = await request.text()
    if (text.length > MAX_BODY_BYTES) return reply({ error: 'invalid_request' }, 413)
    body = JSON.parse(text)
  } catch {
    return reply({ error: 'invalid_request' }, 400)
  }

  const parsed = parseChainReadRequest(body)
  if (!parsed) return reply({ error: 'invalid_request' }, 400)

  try {
    return reply(await runChainRead(parsed))
  } catch (error) {
    if (!(error instanceof RpcUnavailableError)) console.error('[chain] read failed:', error)
    // The browser treats this as "could not read", never as an answer.
    return reply({ error: 'chain_unavailable' }, 503)
  }
}
