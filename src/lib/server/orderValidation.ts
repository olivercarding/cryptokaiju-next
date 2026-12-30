// src/lib/server/orderValidation.ts
// Parses and validates the body of POST /api/orders. Pure functions: no I/O.

import type { OrderNFT, OrderRequest, OrderShippingInfo } from '@/lib/orderTypes'

export type { OrderNFT, OrderRequest, OrderShippingInfo }

export type ParseResult =
  | { ok: true; order: OrderRequest }
  | { ok: false; error: string }

export const MAX_NFTS_PER_ORDER = 20

const TX_HASH = /^0x[0-9a-fA-F]{64}$/
const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const COUNTRY_CODE = /^[A-Z]{2,5}$/
// Printable text only: no control characters.
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/

function text(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed.length > max || CONTROL_CHARS.test(trimmed)) return null
  return trimmed
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseOrderRequest(body: unknown): ParseResult {
  if (!isRecord(body)) return { ok: false, error: 'Invalid request body' }

  const transactionHash = typeof body.transactionHash === 'string' ? body.transactionHash.trim() : ''
  if (!TX_HASH.test(transactionHash)) return { ok: false, error: 'A valid payment transaction hash is required' }

  const walletAddress = typeof body.walletAddress === 'string' ? body.walletAddress.trim() : ''
  if (!ADDRESS.test(walletAddress)) return { ok: false, error: 'A valid wallet address is required' }

  if (!Array.isArray(body.mintedNFTs) || body.mintedNFTs.length === 0) {
    return { ok: false, error: 'At least one NFT is required' }
  }
  if (body.mintedNFTs.length > MAX_NFTS_PER_ORDER) {
    return { ok: false, error: `No more than ${MAX_NFTS_PER_ORDER} NFTs per order` }
  }

  const mintedNFTs: OrderNFT[] = []
  const seen = new Set<string>()
  for (const item of body.mintedNFTs) {
    if (!isRecord(item)) return { ok: false, error: 'Invalid NFT entry' }
    const nfcId = text(item.nfcId, 80)
    const name = text(item.name, 120)
    const tokenUri = text(item.tokenUri, 300)
    if (!nfcId || name === null || tokenUri === null) return { ok: false, error: 'Invalid NFT entry' }
    if (!/^[0-9a-zA-Z]+$/.test(nfcId)) return { ok: false, error: 'Invalid NFT entry' }
    const key = nfcId.toLowerCase()
    if (seen.has(key)) return { ok: false, error: 'The same NFT is listed twice' }
    seen.add(key)
    mintedNFTs.push({ nfcId, name: name || 'Unknown Kaiju', tokenUri })
  }

  if (!isRecord(body.shippingInfo)) return { ok: false, error: 'Shipping information is required' }
  const s = body.shippingInfo

  const fields = {
    firstName: text(s.firstName, 80),
    lastName: text(s.lastName, 80),
    email: text(s.email, 200),
    phone: text(s.phone, 40),
    address1: text(s.address1, 200),
    address2: text(s.address2, 200),
    city: text(s.city, 100),
    state: text(s.state, 100),
    postalCode: text(s.postalCode, 20),
    country: text(s.country, 5),
    countryName: text(s.countryName, 80),
    specialInstructions: text(s.specialInstructions, 500),
  }

  for (const value of Object.values(fields)) {
    if (value === null) return { ok: false, error: 'A shipping field is too long or contains invalid characters' }
  }
  const shippingInfo = fields as OrderShippingInfo

  if (!shippingInfo.firstName || !shippingInfo.lastName) return { ok: false, error: 'First and last name are required' }
  if (!EMAIL.test(shippingInfo.email)) return { ok: false, error: 'A valid email address is required' }
  if (!shippingInfo.address1 || !shippingInfo.city || !shippingInfo.postalCode) {
    return { ok: false, error: 'Address, city and postal code are required' }
  }
  if (!COUNTRY_CODE.test(shippingInfo.country)) return { ok: false, error: 'A country is required' }
  if (shippingInfo.country === 'OTHER' && !shippingInfo.countryName) {
    return { ok: false, error: 'Please enter your country' }
  }

  return {
    ok: true,
    order: {
      transactionHash: transactionHash.toLowerCase(),
      walletAddress: walletAddress.toLowerCase(),
      mintedNFTs,
      shippingInfo,
    },
  }
}

export type CheckParseResult =
  | { ok: true; nfcIds: string[] }
  | { ok: false; error: string }

/** Parses the body of POST /api/orders/check. */
export function parseOrderCheckRequest(body: unknown): CheckParseResult {
  if (!isRecord(body)) return { ok: false, error: 'Invalid request body' }
  if (!Array.isArray(body.nfcIds) || body.nfcIds.length === 0 || body.nfcIds.length > MAX_NFTS_PER_ORDER) {
    return { ok: false, error: 'Between 1 and 20 NFC IDs are required' }
  }
  const nfcIds: string[] = []
  for (const value of body.nfcIds) {
    const nfcId = text(value, 80)
    if (!nfcId || !/^[0-9a-zA-Z]+$/.test(nfcId)) return { ok: false, error: 'Invalid NFC ID' }
    nfcIds.push(nfcId)
  }
  return { ok: true, nfcIds }
}
