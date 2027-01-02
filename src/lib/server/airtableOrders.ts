// src/lib/server/airtableOrders.ts
// Reads and writes shipping orders in Airtable. Server only.

import type { OrderRequest } from './orderValidation'
import { readableNfcId } from './paymentVerification'

export class OrderStoreConfigError extends Error {
  constructor() {
    super('Order storage is not configured')
    this.name = 'OrderStoreConfigError'
  }
}

export class OrderStoreError extends Error {
  constructor(public readonly status: number) {
    super(`Order storage request failed (${status})`)
    this.name = 'OrderStoreError'
  }
}

interface AirtableConfig {
  baseId: string
  tableName: string
  apiKey: string
}

function getConfig(): AirtableConfig {
  const baseId = process.env.AIRTABLE_BASE_ID
  const apiKey = process.env.AIRTABLE_API_KEY
  if (!baseId || !apiKey) throw new OrderStoreConfigError()
  return { baseId, apiKey, tableName: process.env.AIRTABLE_TABLE_NAME || 'Orders' }
}

export function isOrderStoreConfigured(): boolean {
  return Boolean(process.env.AIRTABLE_BASE_ID && process.env.AIRTABLE_API_KEY)
}

function tableUrl(config: AirtableConfig): string {
  return `https://api.airtable.com/v0/${encodeURIComponent(config.baseId)}/${encodeURIComponent(config.tableName)}`
}

/**
 * Confirms the orders table can be read with the configured token. Throws
 * OrderStoreConfigError or OrderStoreError; nothing from the table is kept.
 */
export async function checkOrderStore(signal?: AbortSignal): Promise<void> {
  const config = getConfig()
  const response = await fetch(`${tableUrl(config)}?maxRecords=1&pageSize=1`, {
    headers: { Authorization: `Bearer ${config.apiKey}` },
    cache: 'no-store',
    signal,
  })
  await response.body?.cancel()
  if (!response.ok) throw new OrderStoreError(response.status)
}

/** Quotes a value for use inside an Airtable formula. */
export function formulaString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

async function listRecords(config: AirtableConfig, formula: string, maxRecords: number) {
  const url = `${tableUrl(config)}?maxRecords=${maxRecords}&filterByFormula=${encodeURIComponent(formula)}`
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${config.apiKey}` },
    cache: 'no-store',
  })
  if (!response.ok) throw new OrderStoreError(response.status)
  const body = (await response.json()) as { records?: Array<{ fields: Record<string, unknown> }> }
  return body.records ?? []
}

export interface ExistingOrders {
  /** Order number already saved for this payment, if any. Makes saving idempotent, so the page can retry safely. */
  samePayment: string | null
  /** Other saved orders that already list any of these NFC IDs. */
  sameItems: string[]
}

function lowerText(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase() : ''
}

/**
 * Answers, in one read, the two questions asked before an order is saved: is
 * this payment already on an order (a retry), and do any of these NFC IDs
 * already have one? Airtable counts every request against a monthly
 * allowance, so the two share a request.
 */
export async function findExistingOrders(transactionHash: string, nfcIds: string[]): Promise<ExistingOrders> {
  const config = getConfig()
  const txHash = transactionHash.toLowerCase()
  const hash = formulaString(txHash)
  const inNotes = `FIND(${hash}, LOWER({Special Instructions}&''))>0`
  const itemClauses = nfcIds.map(id => `FIND(${formulaString(id.toLowerCase())}, LOWER({NFC IDs}&''))>0`)
  const formulas = [
    `OR(${[`LOWER({Transaction Hash}&'')=${hash}`, inNotes, ...itemClauses].join(', ')})`,
    // Fallback for a table that has no "Transaction Hash" column yet.
    `OR(${[inNotes, ...itemClauses].join(', ')})`,
  ]

  let lastError: unknown
  for (const formula of formulas) {
    try {
      const records = await listRecords(config, formula, 20)
      let samePayment: string | null = null
      const sameItems: string[] = []
      for (const { fields } of records) {
        const orderNumber = fields['Order Number']
        if (typeof orderNumber !== 'string') continue
        const isThisPayment =
          lowerText(fields['Transaction Hash']) === txHash || lowerText(fields['Special Instructions']).includes(txHash)
        if (isThisPayment) samePayment ??= orderNumber
        else if (!sameItems.includes(orderNumber)) sameItems.push(orderNumber)
      }
      return { samePayment, sameItems }
    } catch (error) {
      lastError = error
      // 422 means the formula names a column the table does not have.
      if (!(error instanceof OrderStoreError && error.status === 422)) throw error
    }
  }
  throw lastError
}

/** The subset of these NFC IDs that already appear on a saved order. */
export async function findOrderedNfcIds(nfcIds: string[]): Promise<string[]> {
  if (nfcIds.length === 0) return []
  const config = getConfig()
  const clauses = nfcIds.map(id => `FIND(${formulaString(id.toLowerCase())}, LOWER({NFC IDs}&''))>0`)
  const records = await listRecords(config, `OR(${clauses.join(', ')})`, 100)
  const saved = records
    .map(record => record.fields['NFC IDs'])
    .filter((value): value is string => typeof value === 'string')
    .map(value => value.toLowerCase())
  return nfcIds.filter(id => saved.some(value => value.includes(id.toLowerCase())))
}

export interface OrderRecordInput {
  orderNumber: string
  order: OrderRequest
  status: 'Payment Confirmed' | 'Needs Review'
  shippingCostUSD: number
  paidEth: string
  ethPriceUSD: number | null
  reviewReasons: string[]
  createdAt: string
  /** Token ID per NFC ID, where it could be read on-chain. */
  tokenIds?: Record<string, string>
}

export function buildOrderFields(input: OrderRecordInput): {
  full: Record<string, unknown>
  legacy: Record<string, unknown>
} {
  const { order } = input
  const s = order.shippingInfo
  const country = s.country === 'OTHER' && s.countryName ? s.countryName : s.country
  const fullAddress = [s.address1, s.address2, s.city, s.state, s.postalCode, country].filter(Boolean).join(', ')

  // Columns the table has always had.
  const base: Record<string, unknown> = {
    'Order Number': input.orderNumber,
    'Customer Name': `${s.firstName} ${s.lastName}`,
    Email: s.email,
    Phone: s.phone,
    'Shipping Address': fullAddress,
    NFTs: order.mintedNFTs
      .map(nft => {
        const tokenId = input.tokenIds?.[nft.nfcId]
        return `${nft.name} (NFC: ${readableNfcId(nft.nfcId)}${tokenId ? `, Token #${tokenId}` : ''})`
      })
      .join(', '),
    'NFT Count': order.mintedNFTs.length,
    'Created At': input.createdAt,
    'NFC IDs': order.mintedNFTs.map(nft => nft.nfcId).join(', '),
    'Token URIs': order.mintedNFTs.map(nft => nft.tokenUri).join(', '),
  }

  const full: Record<string, unknown> = {
    ...base,
    Status: input.status,
    'Special Instructions': s.specialInstructions,
    'Shipping Cost': input.shippingCostUSD,
    Currency: 'USD',
    'Transaction Hash': order.transactionHash,
    'Wallet Address': order.walletAddress,
    'Amount Paid ETH': Number(input.paidEth),
    'Review Notes': input.reviewReasons.join('; '),
  }
  if (input.ethPriceUSD !== null) full['ETH Price USD'] = input.ethPriceUSD

  // Same information squeezed into the original columns, for a table that has
  // not had the payment columns added yet.
  const paymentNote =
    `[payment] tx=${order.transactionHash} wallet=${order.walletAddress} paid=${input.paidEth} ETH` +
    ` expected=$${input.shippingCostUSD.toFixed(2)}`
  const reviewNote = input.reviewReasons.length ? `REVIEW NEEDED: ${input.reviewReasons.join('; ')}` : ''
  const legacy: Record<string, unknown> = {
    ...base,
    Status: 'Payment Confirmed',
    'Special Instructions': [reviewNote, s.specialInstructions, paymentNote].filter(Boolean).join('\n'),
  }

  return { full, legacy }
}

/** Saves the order. Returns the Airtable record id. */
export async function createOrder(input: OrderRecordInput): Promise<{ id: string; usedLegacyColumns: boolean }> {
  const config = getConfig()
  const { full, legacy } = buildOrderFields(input)

  const post = (fields: Record<string, unknown>) =>
    fetch(tableUrl(config), {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields, typecast: true }),
      cache: 'no-store',
    })

  let response = await post(full)
  let usedLegacyColumns = false
  if (response.status === 422) {
    // Unknown column or select option: fall back to the original columns so a
    // paid order is never lost to a schema mismatch.
    response = await post(legacy)
    usedLegacyColumns = true
  }
  if (!response.ok) throw new OrderStoreError(response.status)

  const body = (await response.json()) as { id?: string }
  return { id: body.id ?? '', usedLegacyColumns }
}
