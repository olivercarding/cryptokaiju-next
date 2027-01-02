// src/lib/server/minterAdmin.ts
// What the batch admin page shows about the mint contract and the claim
// service, and the one thing it asks the claim service to do: load the list
// the contract now names. Server only: the claim service's admin token
// (CLAIM_ADMIN_TOKEN) never reaches a browser.

import { CLAIM_API_URL, CLAIM_HEALTH_URL } from '@/lib/claimService'
import { MERKLE_MINTER_ADDRESS, SELECTOR_MINT_PRICE, decodeAddress, decodeUint, isAddress } from '@/lib/kaijuAbi'
import { RpcUnavailableError, ethCallMany, type RpcFetch } from './ethRpc'

type Env = Record<string, string | undefined>

const SELECTOR_PAUSED = '0x5c975abb' // paused()
const SELECTOR_OWNER = '0x8da5cb5b' // owner()
const SELECTOR_GATED_PRICE = '0x2f8cbb1b' // gatedMintPricePerNFTInETH()
const SELECTOR_OPEN_LIST = '0xba6f7388' // openMerkleTreeMetadata()
const SELECTOR_GATED_LIST = '0xf7255751' // gatedMerkleTreeMetadata()

export interface ListOnContract {
  root: string
  /** IPFS address of the full list. */
  hash: string
}

export interface MinterState {
  address: string
  paused: boolean
  owner: string | null
  /** Prices in wei, as decimal strings. */
  openPriceWei: string
  gatedPriceWei: string
  open: ListOnContract
  gated: ListOnContract
}

/** Decodes the answer of a (bytes32 root, string dataIPFSHash) getter. Null when malformed. */
export function decodeListMetadata(hex: string | null): ListOnContract | null {
  if (!hex) return null
  const data = hex.replace(/^0x/, '')
  if (data.length < 192 || !/^[0-9a-fA-F]*$/.test(data)) return null
  const offset = Number(BigInt('0x' + data.slice(64, 128))) * 2
  if (!Number.isSafeInteger(offset) || data.length < offset + 64) return null
  const length = Number(BigInt('0x' + data.slice(offset, offset + 64)))
  if (!Number.isSafeInteger(length) || length > 200 || data.length < offset + 64 + length * 2) return null
  const bytes = data.slice(offset + 64, offset + 64 + length * 2)
  let hash = ''
  for (let i = 0; i < bytes.length; i += 2) hash += String.fromCharCode(parseInt(bytes.slice(i, i + 2), 16))
  return { root: '0x' + data.slice(0, 64).toLowerCase(), hash }
}

/** The contract's current settings. Throws RpcUnavailableError when the chain cannot be read. */
export async function readMinterState(fetchImpl?: RpcFetch): Promise<MinterState> {
  if (!isAddress(MERKLE_MINTER_ADDRESS)) throw new RpcUnavailableError('Contract address is not configured')
  const [paused, owner, openPrice, gatedPrice, openList, gatedList] = await ethCallMany(
    MERKLE_MINTER_ADDRESS,
    [SELECTOR_PAUSED, SELECTOR_OWNER, SELECTOR_MINT_PRICE, SELECTOR_GATED_PRICE, SELECTOR_OPEN_LIST, SELECTOR_GATED_LIST],
    fetchImpl,
    'no-store'
  )
  const open = decodeListMetadata(openList)
  const gated = decodeListMetadata(gatedList)
  const pausedValue = paused ? decodeUint(paused) : null
  const openPriceValue = openPrice ? decodeUint(openPrice) : null
  const gatedPriceValue = gatedPrice ? decodeUint(gatedPrice) : null
  if (!open || !gated || pausedValue === null || openPriceValue === null || gatedPriceValue === null) {
    throw new RpcUnavailableError('Unexpected answer from the contract')
  }
  return {
    address: MERKLE_MINTER_ADDRESS,
    paused: pausedValue !== BigInt(0),
    owner: owner ? decodeAddress(owner) : null,
    openPriceWei: openPriceValue.toString(),
    gatedPriceWei: gatedPriceValue.toString(),
    open,
    gated,
  }
}

/** Where the claim service loads its list. Null when it cannot be derived from the claim address. */
export const CLAIM_CACHE_URL = /\/claim\/?$/.test(CLAIM_API_URL) ? CLAIM_API_URL.replace(/\/claim\/?$/, '/cache') : null

export function claimRefreshConfigured(env: Env = process.env): boolean {
  return CLAIM_CACHE_URL !== null && (env.CLAIM_ADMIN_TOKEN ?? '').trim().length > 0
}

export interface ServiceAnswer {
  ok: boolean
  status: number
  /** The service's JSON answer, when it sent one. */
  body: Record<string, unknown> | null
}

async function ask(url: string, init: RequestInit, fetchImpl: typeof fetch): Promise<ServiceAnswer> {
  try {
    const response = await fetchImpl(url, { ...init, cache: 'no-store' })
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null
    return { ok: response.ok, status: response.status, body: body && typeof body === 'object' ? body : null }
  } catch {
    return { ok: false, status: 0, body: null }
  }
}

/** The claim service's own status report (it answers 503 while it has no current list). */
export async function readClaimHealth(fetchImpl: typeof fetch = fetch): Promise<ServiceAnswer | null> {
  if (!CLAIM_HEALTH_URL) return null
  return ask(CLAIM_HEALTH_URL, { method: 'GET', signal: AbortSignal.timeout(20_000) }, fetchImpl)
}

/**
 * Asks the claim service to load the open list the contract names. Null when
 * that is not set up. A long list can take the service longer than this site
 * waits; the answer then has status 0 and the service's status shows the result.
 */
export async function refreshClaimCache(fetchImpl: typeof fetch = fetch, env: Env = process.env): Promise<ServiceAnswer | null> {
  const token = (env.CLAIM_ADMIN_TOKEN ?? '').trim()
  if (!CLAIM_CACHE_URL || !token) return null
  return ask(
    CLAIM_CACHE_URL,
    { method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(55_000) },
    fetchImpl
  )
}
