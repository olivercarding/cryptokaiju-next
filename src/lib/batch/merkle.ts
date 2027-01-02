// src/lib/batch/merkle.ts
// Builds the list the mint contract checks a mint against.
//
// The contract (MerkleMinter) stores only the root of a merkle tree and the
// IPFS address of the full list. A mint is accepted when the Kaiju's details,
// hashed the same way as here, can be proved to be in that tree:
//
//   open release   keccak256(nfcId, tokenUri, birthday)
//   gated release  keccak256(recipient, nfcId, tokenUri, birthday)
//
// The output has to match, byte for byte, what the project's original
// scripts produced, because the contract and the claim service both read it.
// The tests compare it against lists made by those scripts.

import { encodePacked, keccak256 } from 'thirdweb/utils'

/** Open: first come, first served. Gated: each Kaiju is reserved for one wallet. */
export type BatchKind = 'open' | 'gated'

type Hex = `0x${string}`

export interface ClaimInput {
  /** The NFC chip ID as the contract stores it: its characters as bytes, padded to 32 bytes. */
  nfcId: string
  /** IPFS address of the Kaiju's metadata. */
  tokenUri: string
  /** Date of birth in seconds since 1970, UTC. */
  birthday: number
  /** Gated releases only: the wallet that may mint this Kaiju. */
  recipient?: string
}

export interface Claim extends ClaimInput {
  proof: string[]
}

export interface ClaimList {
  root: string
  /** Keyed "0", "1", … in NFC ID order. */
  claims: Record<string, Claim>
}

const BYTES32 = /^0x[0-9a-f]{64}$/
const ADDRESS = /^0x[0-9a-fA-F]{40}$/

/** An NFC chip ID ("046020BA4E6E80") as the bytes32 the contracts use. Throws if it cannot be one. */
export function nfcIdToBytes32(nfcId: string): string {
  const id = nfcId.trim()
  if (id.length === 0 || id.length > 32 || !/^[\x21-\x7e]+$/.test(id)) throw new Error('Invalid NFC ID')
  let hex = ''
  for (let i = 0; i < id.length; i++) hex += id.charCodeAt(i).toString(16).padStart(2, '0')
  return '0x' + hex.padEnd(64, '0')
}

function leafOf(kind: BatchKind, claim: ClaimInput): string {
  if (!BYTES32.test(claim.nfcId)) throw new Error('NFC ID is not 32 bytes')
  if (!Number.isSafeInteger(claim.birthday) || claim.birthday < 0) throw new Error('Birthday is not a whole number of seconds')
  if (typeof claim.tokenUri !== 'string' || claim.tokenUri.length === 0) throw new Error('Token address is missing')
  if (kind === 'gated') {
    if (!claim.recipient || !ADDRESS.test(claim.recipient)) throw new Error('Recipient is not a wallet address')
    return keccak256(
      encodePacked(
        ['address', 'bytes32', 'string', 'uint256'],
        [claim.recipient as Hex, claim.nfcId as Hex, claim.tokenUri, BigInt(claim.birthday)]
      )
    ).toLowerCase()
  }
  return keccak256(
    encodePacked(['bytes32', 'string', 'uint256'], [claim.nfcId as Hex, claim.tokenUri, BigInt(claim.birthday)])
  ).toLowerCase()
}

// Hashes are compared as lower-case hex of equal length, which orders them
// exactly as comparing their bytes does.
function hashPair(first: string | undefined, second: string | undefined): string {
  if (!first) return second as string
  if (!second) return first
  const [low, high] = first < second ? [first, second] : [second, first]
  return keccak256(`0x${low.slice(2)}${high.slice(2)}` as Hex).toLowerCase()
}

function layersOf(leaves: string[]): string[][] {
  if (leaves.length === 0) throw new Error('A list needs at least one Kaiju')
  const sorted = [...leaves].sort()
  const layers = [sorted.filter((leaf, index) => index === 0 || sorted[index - 1] !== leaf)]
  while (layers[layers.length - 1].length > 1) {
    const layer = layers[layers.length - 1]
    const next: string[] = []
    for (let index = 0; index < layer.length; index += 2) next.push(hashPair(layer[index], layer[index + 1]))
    layers.push(next)
  }
  return layers
}

function proofOf(layers: string[][], leaf: string): string[] {
  let index = layers[0].indexOf(leaf)
  if (index < 0) throw new Error('Entry is not in the list')
  const proof: string[] = []
  for (const layer of layers) {
    const pair = index % 2 === 0 ? index + 1 : index - 1
    if (pair < layer.length) proof.push(layer[pair])
    index = Math.floor(index / 2)
  }
  return proof
}

/** The root and every Kaiju's proof. Throws on a duplicate NFC ID or a malformed entry. */
export function buildClaimList(kind: BatchKind, inputs: ClaimInput[]): ClaimList {
  if (inputs.length === 0) throw new Error('A list needs at least one Kaiju')
  const byNfcId = new Map<string, ClaimInput>()
  for (const input of inputs) {
    const nfcId = input.nfcId.toLowerCase()
    if (byNfcId.has(nfcId)) throw new Error('The same NFC ID appears twice')
    byNfcId.set(nfcId, { ...input, nfcId })
  }
  const ordered = [...byNfcId.keys()].sort().map(nfcId => byNfcId.get(nfcId) as ClaimInput)
  const leaves = ordered.map(claim => leafOf(kind, claim))
  const layers = layersOf(leaves)

  const claims: Record<string, Claim> = {}
  ordered.forEach((claim, index) => {
    const proof = proofOf(layers, leaves[index])
    // Key order is the original scripts', so a rebuilt list reads the same.
    claims[String(index)] =
      kind === 'gated'
        ? { nfcId: claim.nfcId, recipient: claim.recipient, birthday: claim.birthday, tokenUri: claim.tokenUri, proof }
        : { nfcId: claim.nfcId, birthday: claim.birthday, tokenUri: claim.tokenUri, proof }
  })
  return { root: layers[layers.length - 1][0], claims }
}

/** Works a proof up to the root the way the contract does. */
export function proofLeadsToRoot(kind: BatchKind, claim: Claim, root: string): boolean {
  try {
    let hash = leafOf(kind, { ...claim, nfcId: claim.nfcId.toLowerCase() })
    for (const step of claim.proof) {
      if (!BYTES32.test(step.toLowerCase())) return false
      hash = hashPair(hash, step.toLowerCase())
    }
    return hash === root.toLowerCase()
  } catch {
    return false
  }
}

/**
 * Checks a finished list before it is published: the right shape, every proof
 * leads to the stated root, and rebuilding it from its own entries gives the
 * same root. Returns what is wrong, or null when it is sound.
 */
export function checkClaimList(kind: BatchKind, list: unknown): string | null {
  if (!list || typeof list !== 'object') return 'The list is not an object'
  const { root, claims } = list as Record<string, unknown>
  if (typeof root !== 'string' || !BYTES32.test(root.toLowerCase())) return 'The root is not 32 bytes'
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return 'The list has no entries'
  const keys = Object.keys(claims)
  if (keys.length === 0) return 'The list has no entries'
  if (keys.some((key, index) => key !== String(index))) return 'Entries are not numbered from 0'

  const entries: Claim[] = []
  for (const key of keys) {
    const entry = (claims as Record<string, unknown>)[key]
    if (!entry || typeof entry !== 'object') return `Entry ${key} is malformed`
    const { nfcId, tokenUri, birthday, recipient, proof } = entry as Record<string, unknown>
    if (typeof nfcId !== 'string' || typeof tokenUri !== 'string' || typeof birthday !== 'number') return `Entry ${key} is malformed`
    if (!Array.isArray(proof) || !proof.every(step => typeof step === 'string')) return `Entry ${key} has no proof`
    if (kind === 'gated' && typeof recipient !== 'string') return `Entry ${key} names no recipient`
    if (kind === 'open' && recipient !== undefined) return `Entry ${key} names a recipient in an open list`
    const claim: Claim = { nfcId, tokenUri, birthday, proof: proof as string[], ...(kind === 'gated' ? { recipient: recipient as string } : {}) }
    if (!proofLeadsToRoot(kind, claim, root)) return `Entry ${key} does not prove against the root`
    entries.push(claim)
  }

  try {
    if (buildClaimList(kind, entries).root !== root.toLowerCase()) return 'The root does not match the entries'
  } catch (error) {
    return error instanceof Error ? error.message : 'The list could not be rebuilt'
  }
  return null
}
