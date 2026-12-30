// src/lib/consent.ts
// The visitor's choice about measurement and advertising cookies. Pure
// functions over a storage object so they can be unit tested; the React parts
// live in src/components/consent.

export const CONSENT_STORAGE_KEY = 'ck-consent'

/** Raise this when what the visitor is asked to agree to changes; everyone is asked again. */
export const CONSENT_VERSION = 1

/** A choice is kept for six months, then the visitor is asked again. */
export const CONSENT_MAX_AGE_MS = 182 * 24 * 60 * 60 * 1000

export type ConsentChoice = 'granted' | 'denied'

export interface ConsentRecord {
  version: number
  choice: ConsentChoice
  decidedAt: string
}

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem' | 'removeItem'>

/** The stored record, or null if there is none or it is unreadable, outdated or expired. */
export function parseConsent(raw: string | null, now: number = Date.now()): ConsentRecord | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<ConsentRecord> | null
    if (!value || typeof value !== 'object') return null
    if (value.version !== CONSENT_VERSION) return null
    if (value.choice !== 'granted' && value.choice !== 'denied') return null
    if (typeof value.decidedAt !== 'string') return null

    const decidedAt = Date.parse(value.decidedAt)
    if (Number.isNaN(decidedAt)) return null
    if (decidedAt > now + 60_000) return null
    if (now - decidedAt > CONSENT_MAX_AGE_MS) return null

    return { version: CONSENT_VERSION, choice: value.choice, decidedAt: value.decidedAt }
  } catch {
    return null
  }
}

/** The visitor's current choice, or null if they have not made one. Never throws. */
export function readConsent(storage: ReadableStorage | null | undefined, now: number = Date.now()): ConsentChoice | null {
  if (!storage) return null
  try {
    return parseConsent(storage.getItem(CONSENT_STORAGE_KEY), now)?.choice ?? null
  } catch {
    // Storage can be blocked (private mode, browser settings).
    return null
  }
}

/** Saves the choice. Returns false if it could not be saved; the choice then lasts for this visit only. */
export function writeConsent(
  storage: WritableStorage | null | undefined,
  choice: ConsentChoice,
  now: number = Date.now()
): boolean {
  if (!storage) return false
  try {
    const record: ConsentRecord = { version: CONSENT_VERSION, choice, decidedAt: new Date(now).toISOString() }
    storage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record))
    return true
  } catch {
    return false
  }
}

/**
 * Google Consent Mode signals for a choice. The tag container holds Google
 * Analytics and X (Twitter) advertising tags, so one choice covers both kinds.
 */
export function consentModeSignals(choice: ConsentChoice | null): Record<string, 'granted' | 'denied'> {
  const state = choice === 'granted' ? 'granted' : 'denied'
  return {
    analytics_storage: state,
    ad_storage: state,
    ad_user_data: state,
    ad_personalization: state,
  }
}

const TRACKING_COOKIE = /^(_ga|_gid|_gat|_gcl_|_twclid|_twpid|personalization_id|muc_ads)/

/** Names of measurement and advertising cookies in a `document.cookie` string. */
export function trackingCookieNames(cookieString: string): string[] {
  return cookieString
    .split(';')
    .map(part => part.split('=')[0].trim())
    .filter(name => TRACKING_COOKIE.test(name))
}

/** Host and parent domains a cookie may have been set on, e.g. www.example.com → [www.example.com, example.com]. */
export function cookieDomains(hostname: string): string[] {
  const parts = hostname.split('.')
  if (parts.length < 2 || /^[\d.]+$/.test(hostname)) return [hostname]
  const domains: string[] = []
  for (let i = 0; i <= parts.length - 2; i++) domains.push(parts.slice(i).join('.'))
  return domains
}
