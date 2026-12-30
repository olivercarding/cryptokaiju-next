// src/app/api/orders/check/route.ts
// Asked by the shipping page before it takes payment: can an order be saved
// right now, and do any of these NFC IDs already have one? Returns no order
// details.

import { NextRequest, NextResponse } from 'next/server'
import type { OrderCheckResponse } from '@/lib/orderTypes'
import { findOrderedNfcIds, isOrderStoreConfigured } from '@/lib/server/airtableOrders'
import { parseOrderCheckRequest } from '@/lib/server/orderValidation'
import { getClientKey, isRateLimited } from '@/lib/server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function json(body: OrderCheckResponse | { error: string }, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  if (isRateLimited(`orders-check:${getClientKey(request.headers)}`, 30, 60_000)) {
    return json({ error: 'Too many requests. Please wait a minute and try again.' }, 429)
  }

  let body: unknown
  try {
    const raw = await request.text()
    if (raw.length > 5000) return json({ error: 'Request too large' }, 413)
    body = JSON.parse(raw)
  } catch {
    return json({ error: 'Invalid request body' }, 400)
  }

  const parsed = parseOrderCheckRequest(body)
  if (!parsed.ok) return json({ error: parsed.error }, 400)

  if (!isOrderStoreConfigured()) {
    console.error('[orders] order storage is not configured')
    return json({ ready: false, alreadyOrdered: [] })
  }

  try {
    return json({ ready: true, alreadyOrdered: await findOrderedNfcIds(parsed.nfcIds) })
  } catch (error) {
    console.error('[orders] readiness check failed:', error instanceof Error ? error.message : 'unknown')
    return json({ ready: false, alreadyOrdered: [] })
  }
}
