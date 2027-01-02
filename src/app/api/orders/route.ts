// src/app/api/orders/route.ts
// Saves a shipping order after checking the payment on-chain.
// There is deliberately no GET handler: orders cannot be looked up publicly.

import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { calculateShippingUSD } from '@/lib/shipping'
import {
  createOrder,
  findExistingOrders,
  isOrderStoreConfigured,
} from '@/lib/server/airtableOrders'
import { RpcUnavailableError } from '@/lib/server/ethRpc'
import { parseOrderRequest } from '@/lib/server/orderValidation'
import { checkTokenOwnership, verifyShippingPayment } from '@/lib/server/paymentVerification'
import { getClientKey, isRateLimited } from '@/lib/server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BODY_BYTES = 20_000

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function newOrderNumber(): string {
  const time = Date.now().toString(36).toUpperCase()
  const random = randomBytes(3).toString('hex').toUpperCase()
  return `CK-${time}-${random}`
}

export async function POST(request: NextRequest) {
  if (isRateLimited(`orders:${getClientKey(request.headers)}`, 20, 60_000)) {
    return json({ error: 'Too many requests. Please wait a minute and try again.', code: 'rate_limited', retryable: true }, 429)
  }

  let body: unknown
  try {
    const raw = await request.text()
    if (raw.length > MAX_BODY_BYTES) return json({ error: 'Request too large', code: 'invalid_request' }, 413)
    body = JSON.parse(raw)
  } catch {
    return json({ error: 'Invalid request body', code: 'invalid_request' }, 400)
  }

  const parsed = parseOrderRequest(body)
  if (!parsed.ok) return json({ error: parsed.error, code: 'invalid_request' }, 400)
  const order = parsed.order

  if (!isOrderStoreConfigured()) {
    console.error('[orders] order storage is not configured')
    return json(
      { error: 'Orders cannot be saved right now. Your payment is safe; please try again shortly.', code: 'store_unavailable', retryable: true },
      503
    )
  }

  const reviewReasons: string[] = []

  // 1. Check the payment on-chain. This comes first because the page asks
  // again every few seconds while a payment is confirming, and those repeats
  // should not each cost a request to the order store.
  const expectedUSD = calculateShippingUSD(order.shippingInfo.country, order.mintedNFTs.length)
  let payment
  try {
    payment = await verifyShippingPayment({
      transactionHash: order.transactionHash,
      walletAddress: order.walletAddress,
      expectedUSD,
    })
  } catch (error) {
    const code = error instanceof RpcUnavailableError ? 'chain_unavailable' : 'verification_failed'
    console.error('[orders] payment verification error:', code)
    return json(
      { error: 'We could not confirm your payment yet. Your payment is safe; please try again shortly.', code, retryable: true },
      503
    )
  }

  if (payment.outcome === 'rejected') {
    switch (payment.code) {
      case 'not_found':
      case 'pending':
        return json(
          { error: 'Your payment is still being confirmed on the network.', code: 'payment_pending', retryable: true },
          409
        )
      case 'failed':
        return json({ error: 'This payment transaction failed on-chain, so nothing was charged.', code: 'payment_failed' }, 422)
      case 'wrong_recipient':
        return json({ error: 'This transaction is not a shipping payment.', code: 'payment_invalid' }, 422)
      case 'wrong_sender':
        return json({ error: 'This payment was sent from a different wallet.', code: 'payment_invalid' }, 422)
    }
  }
  reviewReasons.push(...payment.reviewReasons)

  // 2. One read of the order store: is this payment already on an order (then
  // this is a retry, and the answer is that order), and do any of these NFC
  // IDs already have one?
  const nfcIds = order.mintedNFTs.map(nft => nft.nfcId)
  try {
    const existing = await findExistingOrders(order.transactionHash, nfcIds)
    if (existing.samePayment) return json({ success: true, orderNumber: existing.samePayment, duplicate: true }, 200)
    if (existing.sameItems.length > 0) reviewReasons.push(`NFC ID already on order ${existing.sameItems.join(', ')}`)
  } catch (error) {
    console.error('[orders] existing-order check failed:', error instanceof Error ? error.name : 'unknown')
    reviewReasons.push('Could not check for an earlier order for this payment or these NFC IDs')
  }

  // 3. A check that flags an order for a person to review, but never blocks it.
  const ownership = await checkTokenOwnership(nfcIds, order.walletAddress)
  reviewReasons.push(...ownership.reasons)

  // 4. Save.
  const orderNumber = newOrderNumber()
  const status = reviewReasons.length > 0 ? 'Needs Review' : 'Payment Confirmed'
  try {
    const saved = await createOrder({
      orderNumber,
      order,
      status,
      shippingCostUSD: expectedUSD,
      paidEth: payment.paidEth,
      ethPriceUSD: payment.ethPriceUSD,
      reviewReasons,
      createdAt: new Date().toISOString(),
      tokenIds: ownership.tokenIds,
    })
    if (saved.usedLegacyColumns) {
      console.warn('[orders] saved using original columns; add the payment columns to the Airtable table')
    }
  } catch (error) {
    console.error('[orders] save failed:', error instanceof Error ? error.message : 'unknown')
    return json(
      { error: 'Your payment was confirmed but the order could not be saved. Please try again.', code: 'store_unavailable', retryable: true },
      502
    )
  }

  return json({ success: true, orderNumber }, 200)
}
