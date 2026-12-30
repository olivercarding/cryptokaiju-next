// src/lib/ipfsUrl.ts
// Safe to import from client components.

/**
 * The path of an IPFS address through this site's own proxy, or null when the
 * address is not an IPFS one. The path ends with a slash, like every path on
 * this site, so the image optimizer receives the file and not a redirect.
 */
export function ipfsProxyPath(uri: string | undefined | null): string | null {
  if (!uri) return null
  let path: string
  if (uri.startsWith('ipfs://')) path = uri.slice('ipfs://'.length).replace(/^ipfs\//, '')
  else if (uri.includes('/ipfs/')) path = uri.split('/ipfs/')[1]
  else return null
  path = path.split(/[?#]/)[0].replace(/\/+$/, '')
  return path ? `/api/ipfs/${path}/` : null
}
