// src/app/api/admin/minter/route.ts
// For a signed-in, approved wallet:
//   GET   the mint contract's current settings and the claim service's status
//   POST  { action: 'refresh' }  ask the claim service to load the open list
//         the contract now names
// The contract itself is only ever changed from the owner's own wallet, in
// the browser. Nothing here can change it.

import { NextRequest } from 'next/server'
import { adminJson, readJsonBody, requireAdmin } from '@/lib/server/adminRequest'
import { claimRefreshConfigured, readClaimHealth, readMinterState, refreshClaimCache } from '@/lib/server/minterAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

async function contractState() {
  try {
    return await readMinterState()
  } catch (error) {
    console.error('[admin] contract read failed:', error instanceof Error ? error.message : 'unknown')
    return null
  }
}

export async function GET(request: NextRequest) {
  const caller = requireAdmin(request, 'minter', 120)
  if (!('address' in caller)) return caller
  const [contract, service] = await Promise.all([contractState(), readClaimHealth()])
  return adminJson({ contract, service, canRefresh: claimRefreshConfigured() })
}

export async function POST(request: NextRequest) {
  const caller = requireAdmin(request, 'minter-refresh', 10)
  if (!('address' in caller)) return caller
  const read = await readJsonBody(request, 1000)
  if (!('body' in read)) return read
  if ((read.body as Record<string, unknown> | null)?.action !== 'refresh') return adminJson({ error: 'Invalid request' }, 400)

  const refresh = await refreshClaimCache()
  if (!refresh) return adminJson({ error: 'The claim service is not set up here (CLAIM_ADMIN_TOKEN is missing).' }, 503)
  return adminJson({ refresh, service: await readClaimHealth() })
}
