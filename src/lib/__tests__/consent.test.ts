import { describe, expect, it } from 'vitest'
import {
  CONSENT_MAX_AGE_MS,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  consentModeSignals,
  cookieDomains,
  parseConsent,
  readConsent,
  trackingCookieNames,
  writeConsent,
} from '@/lib/consent'

const NOW = Date.parse('2027-01-10T12:00:00Z')

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

const record = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({ version: CONSENT_VERSION, choice: 'granted', decidedAt: new Date(NOW - 1000).toISOString(), ...overrides })

describe('reading a stored choice', () => {
  it('has no choice until one is made', () => {
    expect(readConsent(memoryStorage(), NOW)).toBeNull()
    expect(readConsent(null, NOW)).toBeNull()
  })

  it('round-trips both choices', () => {
    for (const choice of ['granted', 'denied'] as const) {
      const storage = memoryStorage()
      expect(writeConsent(storage, choice, NOW)).toBe(true)
      expect(readConsent(storage, NOW + 5000)).toBe(choice)
    }
  })

  it('asks again when the stored value is not a valid record', () => {
    for (const raw of ['', 'yes', 'null', '[]', '{"choice":"granted"}', record({ choice: 'maybe' }), record({ decidedAt: 'soon' }), record({ decidedAt: 5 })]) {
      expect(parseConsent(raw, NOW)).toBeNull()
    }
  })

  it('asks again when what is being agreed to has changed', () => {
    expect(parseConsent(record({ version: CONSENT_VERSION + 1 }), NOW)).toBeNull()
    expect(parseConsent(record({ version: CONSENT_VERSION - 1 }), NOW)).toBeNull()
  })

  it('asks again after six months, for either choice', () => {
    const old = new Date(NOW - CONSENT_MAX_AGE_MS - 1000).toISOString()
    const recent = new Date(NOW - CONSENT_MAX_AGE_MS + 60_000).toISOString()
    expect(parseConsent(record({ decidedAt: old }), NOW)).toBeNull()
    expect(parseConsent(record({ choice: 'denied', decidedAt: old }), NOW)).toBeNull()
    expect(parseConsent(record({ decidedAt: recent }), NOW)?.choice).toBe('granted')
  })

  it('does not trust a choice dated in the future', () => {
    expect(parseConsent(record({ decidedAt: new Date(NOW + 86_400_000).toISOString() }), NOW)).toBeNull()
  })

  it('treats blocked storage as no choice, without throwing', () => {
    const blocked = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
      removeItem: () => {},
    }
    expect(readConsent(blocked, NOW)).toBeNull()
    expect(writeConsent(blocked, 'granted', NOW)).toBe(false)
    expect(writeConsent(null, 'granted', NOW)).toBe(false)
  })

  it('stores only the choice, its date and the version', () => {
    const storage = memoryStorage()
    writeConsent(storage, 'denied', NOW)
    expect(JSON.parse(storage.data.get(CONSENT_STORAGE_KEY) as string)).toEqual({
      version: CONSENT_VERSION,
      choice: 'denied',
      decidedAt: '2027-01-10T12:00:00.000Z',
    })
  })
})

describe('consent signals', () => {
  it('denies everything unless consent was given', () => {
    const denied = { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }
    expect(consentModeSignals(null)).toEqual(denied)
    expect(consentModeSignals('denied')).toEqual(denied)
  })

  it('grants measurement and advertising together when consent was given', () => {
    expect(new Set(Object.values(consentModeSignals('granted')))).toEqual(new Set(['granted']))
  })
})

describe('clearing cookies after consent is withdrawn', () => {
  it('finds measurement and advertising cookies and leaves the rest', () => {
    const cookies = '_ga=GA1.1.1; theme=dark; _ga_ABC123=GS1; _gid=x; _gcl_au=1; _twclid=abc; session=keep; personalization_id=v1'
    expect(trackingCookieNames(cookies)).toEqual(['_ga', '_ga_ABC123', '_gid', '_gcl_au', '_twclid', 'personalization_id'])
    expect(trackingCookieNames('')).toEqual([])
  })

  it('lists the domains a cookie may sit on', () => {
    expect(cookieDomains('www.cryptokaiju.io')).toEqual(['www.cryptokaiju.io', 'cryptokaiju.io'])
    expect(cookieDomains('cryptokaiju.io')).toEqual(['cryptokaiju.io'])
    expect(cookieDomains('localhost')).toEqual(['localhost'])
    expect(cookieDomains('127.0.0.1')).toEqual(['127.0.0.1'])
  })
})
