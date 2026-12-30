// src/lib/shippingClaims.ts
// Browser-side record of mints that still need shipping details, and of a
// shipping order in progress. Kept in localStorage so it survives closing the
// tab, and written when the mint transaction is sent, not when a dialog is
// clicked. Functions take the storage as a parameter so they can be tested.

import type { OrderShippingInfo } from '@/lib/orderTypes'

export const CLAIMS_STORAGE_KEY = 'cryptokaiju:shipping-claims:v1'

export interface ClaimNFT {
  /** NFC ID as used on-chain (0x-prefixed bytes32 hex). */
  nfcId: string
  tokenUri: string
  birthday: number
  name?: string
  image?: string
}

export interface MintClaim {
  /** Mint transaction hash, lower case. */
  mintTxHash: string
  /** Wallet that minted, lower case. */
  wallet: string
  mintedAt: number
  /** False until the mint transaction is confirmed on-chain. */
  confirmed: boolean
  nfts: ClaimNFT[]
  /** Set once a shipping order covering this mint is saved. */
  orderNumber?: string
}

export interface ShipmentDraft {
  wallet: string
  form: OrderShippingInfo
  /** Present once the shipping payment has been sent. */
  payment?: { txHash: string; from: string; nfcIds: string[]; sentAt: number }
}

interface ClaimStore {
  version: 1
  claims: MintClaim[]
  drafts: ShipmentDraft[]
}

export type ClaimStorage = Pick<Storage, 'getItem' | 'setItem'>

const MAX_CLAIMS = 50

/** localStorage when available (it is not during server rendering or in some private modes). */
export function browserStorage(): ClaimStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

function load(storage: ClaimStorage | null): ClaimStore {
  const empty: ClaimStore = { version: 1, claims: [], drafts: [] }
  if (!storage) return empty
  try {
    const raw = storage.getItem(CLAIMS_STORAGE_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Partial<ClaimStore>
    if (parsed.version !== 1 || !Array.isArray(parsed.claims)) return empty
    return { version: 1, claims: parsed.claims, drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [] }
  } catch {
    return empty
  }
}

function save(storage: ClaimStorage | null, store: ClaimStore): void {
  if (!storage) return
  try {
    storage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Storage full or blocked: the on-chain lookup remains as a fallback.
  }
}

/** Normalises an NFC ID from the claim service to 0x-prefixed lower case. */
export function normaliseNfcId(nfcId: string): string {
  const trimmed = nfcId.trim()
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(trimmed)) {
    return (trimmed.startsWith('0x') ? trimmed : `0x${trimmed}`).toLowerCase()
  }
  return trimmed
}

/** Records a mint as soon as its transaction is sent. Safe to call twice. */
export function recordMint(
  storage: ClaimStorage | null,
  mint: { mintTxHash: string; wallet: string; nfts: ClaimNFT[]; confirmed?: boolean; mintedAt?: number }
): void {
  const store = load(storage)
  const mintTxHash = mint.mintTxHash.toLowerCase()
  const existing = store.claims.find(claim => claim.mintTxHash === mintTxHash)
  if (existing) {
    existing.confirmed = existing.confirmed || Boolean(mint.confirmed)
    save(storage, store)
    return
  }
  store.claims.push({
    mintTxHash,
    wallet: mint.wallet.toLowerCase(),
    mintedAt: mint.mintedAt ?? Date.now(),
    confirmed: Boolean(mint.confirmed),
    nfts: mint.nfts.map(nft => ({ ...nft, nfcId: normaliseNfcId(nft.nfcId) })),
  })
  store.claims = store.claims.slice(-MAX_CLAIMS)
  save(storage, store)
}

export function confirmMint(storage: ClaimStorage | null, mintTxHash: string): void {
  const store = load(storage)
  const claim = store.claims.find(c => c.mintTxHash === mintTxHash.toLowerCase())
  if (claim) {
    claim.confirmed = true
    save(storage, store)
  }
}

/** Removes a mint whose transaction failed. */
export function removeMint(storage: ClaimStorage | null, mintTxHash: string): void {
  const store = load(storage)
  store.claims = store.claims.filter(c => c.mintTxHash !== mintTxHash.toLowerCase())
  save(storage, store)
}

/** Stores metadata (name, image) fetched after the mint. */
export function updateClaimNfts(storage: ClaimStorage | null, nfts: ClaimNFT[]): void {
  const store = load(storage)
  const byId = new Map(nfts.map(nft => [normaliseNfcId(nft.nfcId), nft]))
  for (const claim of store.claims) {
    claim.nfts = claim.nfts.map(nft => {
      const update = byId.get(nft.nfcId)
      return update ? { ...nft, name: update.name ?? nft.name, image: update.image ?? nft.image } : nft
    })
  }
  save(storage, store)
}

/** Mints by this wallet that have no shipping order yet. */
export function getOpenClaims(storage: ClaimStorage | null, wallet: string): MintClaim[] {
  const w = wallet.toLowerCase()
  return load(storage).claims.filter(claim => claim.wallet === w && !claim.orderNumber)
}

/** Order numbers already saved for this wallet's mints, newest first. */
export function getOrderNumbers(storage: ClaimStorage | null, wallet: string): string[] {
  const w = wallet.toLowerCase()
  const numbers = load(storage)
    .claims.filter(claim => claim.wallet === w && claim.orderNumber)
    .sort((a, b) => b.mintedAt - a.mintedAt)
    .map(claim => claim.orderNumber as string)
  return [...new Set(numbers)]
}

export function getDraft(storage: ClaimStorage | null, wallet: string): ShipmentDraft | null {
  const w = wallet.toLowerCase()
  return load(storage).drafts.find(draft => draft.wallet === w) ?? null
}

export function saveDraft(storage: ClaimStorage | null, draft: ShipmentDraft): void {
  const store = load(storage)
  const wallet = draft.wallet.toLowerCase()
  store.drafts = store.drafts.filter(d => d.wallet !== wallet)
  store.drafts.push({ ...draft, wallet })
  save(storage, store)
}

/**
 * Marks an order as saved: every mint whose NFTs are all covered by the order
 * gets the order number, and the draft (address, payment) is removed.
 */
export function completeOrder(storage: ClaimStorage | null, wallet: string, nfcIds: string[], orderNumber: string): void {
  const store = load(storage)
  const w = wallet.toLowerCase()
  const covered = new Set(nfcIds.map(normaliseNfcId))
  for (const claim of store.claims) {
    if (claim.wallet === w && !claim.orderNumber && claim.nfts.every(nft => covered.has(nft.nfcId))) {
      claim.orderNumber = orderNumber
    }
  }
  store.drafts = store.drafts.filter(d => d.wallet !== w)
  save(storage, store)
}
