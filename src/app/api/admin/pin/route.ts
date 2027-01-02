// src/app/api/admin/pin/route.ts
// Publishes a batch's files to IPFS for a signed-in, approved wallet.
//   { kind: 'metadata', batchKind, row, imageHash }  one Kaiju's metadata
//   { kind: 'list', batchKind, list }                the finished list
// Nothing is published as sent: a row is checked and its metadata written
// here, and a list must prove against its own root.

import { NextRequest } from 'next/server'
import { MAX_CSV_ROWS } from '@/lib/batch/csv'
import { checkClaimList, type BatchKind, type ClaimList } from '@/lib/batch/merkle'
import { buildMetadata, columnsFor, isIpfsHash, readBatch } from '@/lib/batch/rows'
import { adminJson, readJsonBody, requireAdmin } from '@/lib/server/adminRequest'
import { PinningError, pinJson, pinningConfigured } from '@/lib/server/pinning'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const isKind = (value: unknown): value is BatchKind => value === 'open' || value === 'gated'

export async function POST(request: NextRequest) {
  const caller = requireAdmin(request, 'pin', 600)
  if (!('address' in caller)) return caller
  if (!pinningConfigured()) return adminJson({ error: 'Pinning is not set up (PINATA_JWT is missing).' }, 503)

  const read = await readJsonBody(request, 3_000_000)
  if (!('body' in read)) return read
  const { kind, batchKind, row, imageHash, list } = (read.body ?? {}) as Record<string, unknown>
  if (!isKind(batchKind)) return adminJson({ error: 'Invalid request' }, 400)

  try {
    if (kind === 'metadata') {
      if (!row || typeof row !== 'object' || typeof imageHash !== 'string' || !isIpfsHash(imageHash)) {
        return adminJson({ error: 'Invalid request' }, 400)
      }
      const columns = columnsFor(batchKind)
      const cells = columns.map(column => {
        const value = (row as Record<string, unknown>)[column]
        return typeof value === 'string' ? value : ''
      })
      const { rows, problems } = readBatch({ headers: columns, rows: [cells] }, batchKind)
      if (problems.length > 0 || rows.length !== 1) {
        return adminJson({ error: problems[0] ? `${problems[0].column}: ${problems[0].message}` : 'Invalid row' }, 400)
      }
      const hash = await pinJson(buildMetadata(rows[0], imageHash), `kaiju-${rows[0].nfcId}-metadata.json`)
      return adminJson({ hash })
    }

    if (kind === 'list') {
      const problem = checkClaimList(batchKind, list)
      if (problem) return adminJson({ error: `The list was not published: ${problem}.` }, 400)
      const checked = list as ClaimList
      const count = Object.keys(checked.claims).length
      if (count > MAX_CSV_ROWS) return adminJson({ error: 'The list is too long.' }, 400)
      const hash = await pinJson(checked, `cryptokaiju-${batchKind}-list-${new Date().toISOString().slice(0, 10)}.json`)
      return adminJson({ hash, root: checked.root, count })
    }
  } catch (error) {
    console.error('[admin] pin failed:', error instanceof PinningError ? error.message : 'unknown')
    return adminJson({ error: error instanceof PinningError ? error.message : 'The file could not be published.' }, 502)
  }

  return adminJson({ error: 'Invalid request' }, 400)
}
