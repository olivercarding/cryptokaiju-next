// src/app/api/chain/stats/route.ts
// The mint price and the number of Kaiju minted, read from the contracts.
// Every visitor gets the same answer, so it is kept at the edge for a few
// seconds: one read of the chain serves everyone on the home page.

import { NextRequest, NextResponse } from 'next/server'
import { readChainStats } from '@/lib/server/chainApi'
import { RpcUnavailableError } from '@/lib/server/ethRpc'
import { getClientKey, isRateLimited } from '@/lib/server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const NO_STORE = { 'Cache-Control': 'no-store' }
// Browsers always ask again; the edge answers from its copy for 15 seconds
// and may hand out that copy for 15 more while it fetches a new one. With the
// page asking every 30 seconds, a price on screen is at most a minute old,
// as it was when each browser read the contract itself.
const SHARED = { 'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=15' }

export async function GET(request: NextRequest) {
  if (isRateLimited(`chain-stats:${getClientKey(request.headers)}`, 60, 60_000)) {
    return NextResponse.json({ error: 'too_many_requests' }, { status: 429, headers: NO_STORE })
  }

  try {
    return NextResponse.json(await readChainStats(), { headers: SHARED })
  } catch (error) {
    if (!(error instanceof RpcUnavailableError)) console.error('[chain] stats failed:', error)
    // Never cached: an outage must not be remembered as the answer.
    return NextResponse.json({ error: 'chain_unavailable' }, { status: 503, headers: NO_STORE })
  }
}
