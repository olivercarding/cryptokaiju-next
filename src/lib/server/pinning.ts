// src/lib/server/pinning.ts
// Publishes a file to IPFS through the project's Pinata account and returns
// its address. Used only by the batch admin routes. Server only: the Pinata
// key (PINATA_JWT) never reaches a browser.

import { isCidV0 } from '@/lib/batch/rows'

const PIN_URL = 'https://api.pinata.cloud/pinning/pinFileToIPFS'

type Env = Record<string, string | undefined>

export class PinningError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'PinningError'
  }
}

export function pinningConfigured(env: Env = process.env): boolean {
  return (env.PINATA_JWT ?? '').trim().length > 0
}

/** How long to wait before each further try when Pinata answers "too many requests". */
const BUSY_WAITS_MS = [1500, 4000]

/** Pins one file and returns its 46-character address. Throws PinningError when it could not be pinned. */
export async function pinBlob(
  blob: Blob,
  name: string,
  fetchImpl: typeof fetch = fetch,
  env: Env = process.env,
  busyWaitsMs: number[] = BUSY_WAITS_MS
): Promise<string> {
  const jwt = (env.PINATA_JWT ?? '').trim()
  if (!jwt) throw new PinningError('Pinning is not set up')

  const send = async () => {
    const form = new FormData()
    form.append('file', blob, name)
    // Version 0 addresses are the 46-character "Qm…" form the contract requires for the list.
    form.append('pinataOptions', JSON.stringify({ cidVersion: 0 }))
    form.append('pinataMetadata', JSON.stringify({ name }))
    try {
      return await fetchImpl(PIN_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt}` },
        body: form,
        cache: 'no-store',
        signal: AbortSignal.timeout(30_000),
      })
    } catch {
      throw new PinningError('Pinata could not be reached')
    }
  }

  let response = await send()
  for (const wait of busyWaitsMs) {
    if (response.status !== 429) break
    await new Promise(resolve => setTimeout(resolve, wait))
    response = await send()
  }
  if (!response.ok) throw new PinningError(`Pinata refused the upload (${response.status})`, response.status)

  const answer = (await response.json().catch(() => null)) as { IpfsHash?: unknown } | null
  const hash = answer?.IpfsHash
  if (typeof hash !== 'string' || !isCidV0(hash)) throw new PinningError('Pinata answered without an address')
  return hash
}

/** Pins a JSON document exactly as JSON.stringify writes it. */
export function pinJson(
  content: unknown,
  name: string,
  fetchImpl: typeof fetch = fetch,
  env: Env = process.env,
  busyWaitsMs?: number[]
): Promise<string> {
  return pinBlob(new Blob([JSON.stringify(content)], { type: 'application/json' }), name, fetchImpl, env, busyWaitsMs)
}
