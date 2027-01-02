// src/lib/server/health.ts
// Checks that the services this site depends on are answering. The report
// names each dependency and its state only: no settings, addresses or error
// text. Server only.

import { unstable_cache } from 'next/cache'
import { CLAIM_HEALTH_URL } from '@/lib/claimService'
import { checkContentful, hasContentfulSettings } from '@/lib/contentful'
import { checkOrderStore, isOrderStoreConfigured, OrderStoreError } from './airtableOrders'
import { rpcCall } from './ethRpc'

export type CheckState = 'ok' | 'failing' | 'not_configured'

export interface HealthReport {
  status: 'ok' | 'failing'
  checkedAt: string
  checks: Record<string, CheckState>
}

/** Resolves to a state, or throws / times out when the dependency is failing. */
export type HealthCheck = (signal: AbortSignal) => Promise<CheckState>

const CHECK_TIMEOUT_MS = 8000
const REPORT_TTL_MS = 60_000
const OPENSEA_COLLECTION_URL = 'https://api.opensea.io/api/v2/collections/cryptokaiju'

/** A short reason for the server log. Never includes a URL or a credential. */
function reasonOf(error: unknown): string {
  if (error && typeof error === 'object') {
    const { name, status } = error as { name?: unknown; status?: unknown }
    if (typeof status === 'number') return `status ${status}`
    if (typeof name === 'string') return name
  }
  return 'error'
}

async function runOne(name: string, check: HealthCheck, timeoutMs: number): Promise<CheckState> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(Object.assign(new Error('timed out'), { name: 'TimeoutError' }))
      }, timeoutMs)
    })
    const state = await Promise.race([check(controller.signal), timeout])
    if (state !== 'ok') console.error(`[health] ${name}: ${state}`)
    return state
  } catch (error) {
    console.error(`[health] ${name}: failing (${reasonOf(error)})`)
    return 'failing'
  } finally {
    clearTimeout(timer)
  }
}

/** Runs every check at once. Anything other than "ok" makes the report failing. */
export async function runHealthChecks(
  checks: Record<string, HealthCheck>,
  timeoutMs = CHECK_TIMEOUT_MS,
  now: () => Date = () => new Date()
): Promise<HealthReport> {
  const names = Object.keys(checks)
  const states = await Promise.all(names.map(name => runOne(name, checks[name], timeoutMs)))
  const result: Record<string, CheckState> = {}
  names.forEach((name, index) => {
    result[name] = states[index]
  })
  return {
    status: states.every(state => state === 'ok') ? 'ok' : 'failing',
    checkedAt: now().toISOString(),
    checks: result,
  }
}

async function expectOk(url: string, init: RequestInit): Promise<CheckState> {
  const response = await fetch(url, { ...init, cache: 'no-store' })
  if (!response.ok) {
    await response.body?.cancel()
    throw Object.assign(new Error('unexpected status'), { status: response.status })
  }
  return 'ok'
}

/* ------------------------------ orders table ------------------------------ */

// Airtable counts every request against a monthly allowance (1,000 on the free
// plan), and this page may be polled every minute by an uptime monitor. So the
// orders table is read at most once in each six-hour window while it is
// healthy, and once in each quarter-hour window while it is not, and every
// server instance shares that one answer. The shipping page does its own live
// check before it takes a payment, so buyers never depend on this one.
const ORDERS_OK_WINDOW_MS = 6 * 60 * 60_000
const ORDERS_RETRY_WINDOW_MS = 15 * 60_000
const ORDERS_ANSWER_KEPT_SECONDS = 24 * 60 * 60

/** What one read of the orders table found. Never includes the error text. */
export interface OrdersProbe {
  ok: boolean
  status: number | null
}

/** Runs `read` once per key and gives every caller, on every server instance, the same answer. */
export type SharedAnswer = (key: string[], read: () => Promise<OrdersProbe>) => Promise<OrdersProbe>

async function readOrdersTable(): Promise<OrdersProbe> {
  try {
    await checkOrderStore(AbortSignal.timeout(CHECK_TIMEOUT_MS - 2000))
    return { ok: true, status: null }
  } catch (error) {
    return { ok: false, status: error instanceof OrderStoreError ? error.status : null }
  }
}

const frameworkSharedAnswer: SharedAnswer = (key, read) =>
  unstable_cache(read, key, { revalidate: ORDERS_ANSWER_KEPT_SECONDS })()

export function createOrdersCheck(
  shared: SharedAnswer = frameworkSharedAnswer,
  nowMs: () => number = Date.now,
  read: () => Promise<OrdersProbe> = readOrdersTable
): HealthCheck {
  return async () => {
    if (!isOrderStoreConfigured()) return 'not_configured'
    const now = nowMs()
    let probe = await shared(['health-orders', 'ok-window', String(Math.floor(now / ORDERS_OK_WINDOW_MS))], read)
    if (!probe.ok) {
      // It failed earlier in this six-hour window. Look again, but no more
      // than once a quarter of an hour, so a fix shows up without a long wait.
      probe = await shared(['health-orders', 'retry-window', String(Math.floor(now / ORDERS_RETRY_WINDOW_MS))], read)
    }
    if (!probe.ok) throw Object.assign(new Error('orders table could not be read'), { status: probe.status ?? undefined })
    return 'ok'
  }
}

/** The site's dependencies. Each check is one cheap read. */
export const DEPENDENCY_CHECKS: Record<string, HealthCheck> = {
  // Airtable: where paid shipping orders are saved.
  orders: createOrdersCheck(),

  // Contentful: blog and Kaijudex content.
  content: async () => {
    if (!hasContentfulSettings()) return 'not_configured'
    await checkContentful()
    return 'ok'
  },

  // OpenSea: marketplace data for "My Kaiju" and token lookups.
  marketplace: async signal => {
    const apiKey = process.env.OPENSEA_API_KEY
    if (!apiKey) return 'not_configured'
    return expectOk(OPENSEA_COLLECTION_URL, { headers: { Accept: 'application/json', 'X-API-KEY': apiKey }, signal })
  },

  // Ethereum: token pages and payment verification.
  ethereum: async () => {
    const { result } = await rpcCall<string>('eth_blockNumber', [])
    if (typeof result !== 'string') throw new Error('no block number')
    return 'ok'
  },

  // The wallet service's client ID. Without it the site still loads and reads
  // the blockchain, but nobody can connect a wallet, mint or pay for shipping.
  wallet: async () => (process.env.NEXT_PUBLIC_THIRDWEB_CLIENT_ID?.trim() ? 'ok' : 'not_configured'),

  // The service that reserves a box before minting.
  mintService: async signal => {
    if (!CLAIM_HEALTH_URL) return 'not_configured'
    const response = await fetch(CLAIM_HEALTH_URL, { headers: { Accept: 'application/json' }, signal, cache: 'no-store' })
    if (!response.ok) {
      await response.body?.cancel()
      throw Object.assign(new Error('unexpected status'), { status: response.status })
    }
    const body = (await response.json().catch(() => null)) as { status?: unknown } | null
    if (body?.status !== 'ok') throw new Error('service reports a problem')
    return 'ok'
  },
}

let cached: { report: HealthReport; expires: number } | null = null
let inFlight: Promise<HealthReport> | null = null

/**
 * The current report. Kept for a minute and shared between simultaneous
 * callers, so this endpoint cannot be used to hammer the services it checks.
 */
export async function getHealthReport(
  checks: Record<string, HealthCheck> = DEPENDENCY_CHECKS,
  nowMs: () => number = Date.now
): Promise<HealthReport> {
  if (cached && cached.expires > nowMs()) return cached.report
  if (!inFlight) {
    inFlight = runHealthChecks(checks)
      .then(report => {
        cached = { report, expires: nowMs() + REPORT_TTL_MS }
        return report
      })
      .finally(() => {
        inFlight = null
      })
  }
  return inFlight
}

/** Test helper. */
export function resetHealthReport(): void {
  cached = null
  inFlight = null
}
