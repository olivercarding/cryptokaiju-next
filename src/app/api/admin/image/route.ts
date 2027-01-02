// src/app/api/admin/image/route.ts
// Publishes one Kaiju image to IPFS for a signed-in, approved wallet and
// returns its address. One image per request, so a large batch never comes
// near the size a single request may be.

import { NextRequest } from 'next/server'
import { adminJson, requireAdmin } from '@/lib/server/adminRequest'
import { PinningError, pinBlob, pinningConfigured } from '@/lib/server/pinning'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Just under the size of request the host accepts. Larger images are pinned in Pinata and their address pasted. */
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
const IMAGE_NAME = /^[^/\\]{1,200}\.(png|jpe?g|gif|webp)$/i

export async function POST(request: NextRequest) {
  const caller = requireAdmin(request, 'image', 300)
  if (!('address' in caller)) return caller
  if (!pinningConfigured()) return adminJson({ error: 'Pinning is not set up (PINATA_JWT is missing).' }, 503)

  let file: unknown
  try {
    file = (await request.formData()).get('file')
  } catch {
    return adminJson({ error: 'Invalid upload' }, 400)
  }
  if (!(file instanceof File)) return adminJson({ error: 'Invalid upload' }, 400)
  if (!IMAGE_NAME.test(file.name) || !IMAGE_TYPES.has(file.type)) {
    return adminJson({ error: 'Images must be PNG, JPEG, GIF or WebP files.' }, 400)
  }
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    return adminJson({ error: 'This image is larger than 4 MB. Pin it in Pinata and put its address in the spreadsheet.' }, 413)
  }

  try {
    return adminJson({ name: file.name, hash: await pinBlob(file, file.name) })
  } catch (error) {
    console.error('[admin] image pin failed:', error instanceof PinningError ? error.message : 'unknown')
    return adminJson({ error: error instanceof PinningError ? error.message : 'The image could not be published.' }, 502)
  }
}
