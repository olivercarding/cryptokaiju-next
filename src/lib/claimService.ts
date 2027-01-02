// src/lib/claimService.ts
// Addresses of the service that reserves a mintable box. Safe to import from
// client components.

export const CLAIM_API_URL =
  process.env.NEXT_PUBLIC_CLAIM_API_URL || 'https://us-central1-cryptokaiju-claim.cloudfunctions.net/claim'

const sibling = (name: string): string | null =>
  /\/claim\/?$/.test(CLAIM_API_URL) ? CLAIM_API_URL.replace(/\/claim\/?$/, `/${name}`) : null

/** Hands a reservation back. Null when it cannot be derived from the claim address. */
export const RELEASE_API_URL = sibling('release')

/** The service's own status report. Null when it cannot be derived. */
export const CLAIM_HEALTH_URL = sibling('health')
