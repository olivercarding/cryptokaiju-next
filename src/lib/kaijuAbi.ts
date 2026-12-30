// src/lib/kaijuAbi.ts
// How the site talks to the CryptoKaiju contract, as plain functions with no
// network code: building calls, reading answers, and the NFC ID formats.
// Used on the server and in the browser.

export const KAIJU_NFT_ADDRESS = '0x102c527714ab7e652630cac7a30abb482b041fd0'

// Multicall3, deployed at the same address on every major chain. It runs many
// read calls inside one eth_call and reports, per call, whether the contract
// accepted it. That is how "this token does not exist" is told apart from
// "the chain could not be read".
export const MULTICALL3_ADDRESS = '0xca11bde05977b3631167028862be2a173976ca11'

const SELECTOR_AGGREGATE3 = '0x82ad56cb' // aggregate3((address,bool,bytes)[])
export const SELECTOR_OWNER_OF = '0x6352211e' // ownerOf(uint256)
export const SELECTOR_TOKEN_DETAILS = '0xfc314e31' // tokenDetails(uint256)
export const SELECTOR_NFC_DETAILS = '0x5cacd319' // nfcDetails(bytes32)
export const SELECTOR_TOKENS_OF = '0x5a3f2672' // tokensOf(address)
export const SELECTOR_TOKEN_BY_INDEX = '0x4f6ccce7' // tokenByIndex(uint256)
export const SELECTOR_TOTAL_SUPPLY = '0x18160ddd' // totalSupply()

// The contract that sells mystery boxes.
export const MERKLE_MINTER_ADDRESS =
  process.env.NEXT_PUBLIC_MERKLE_MINTER_ADDRESS || '0x86153A0d9c060BE48A0cfc2daEed3Eee957C9DD7'
export const SELECTOR_MINT_PRICE = '0x0446a91d' // pricePerNFTInETH()

/** The contracts the site reads, by the name the browser uses for them. */
export const READ_TARGETS = { kaiju: KAIJU_NFT_ADDRESS, minter: MERKLE_MINTER_ADDRESS } as const
export type ReadTarget = keyof typeof READ_TARGETS
export const isReadTarget = (value: unknown): value is ReadTarget =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(READ_TARGETS, value)

/** Decodes a single uint256 answer (a price, a count). Null when malformed. */
export function decodeUint(hex: string): bigint | null {
  const data = hex.replace(/^0x/, '')
  if (data.length !== 64 || !/^[0-9a-fA-F]+$/.test(data)) return null
  return BigInt('0x' + data)
}

/**
 * The home page's two numbers from the raw answers of totalSupply() and
 * pricePerNFTInETH(). A number is null where the contract gave no usable
 * answer; a price of zero counts as no answer, so nothing is ever offered
 * for free by mistake.
 */
export function statsFromAnswers(
  supplyHex: string | null | undefined,
  priceHex: string | null | undefined
): { mintPriceWei: bigint | null; totalSupply: number | null } {
  const supply = supplyHex ? decodeUint(supplyHex) : null
  const price = priceHex ? decodeUint(priceHex) : null
  return {
    mintPriceWei: price !== null && price > BigInt(0) ? price : null,
    totalSupply: supply !== null && supply <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(supply) : null,
  }
}

/** One 32-byte ABI word, as hex without a prefix. */
export const word = (value: bigint | number) => BigInt(value).toString(16).padStart(64, '0')

/** Token IDs are plain non-negative whole numbers without leading zeros. Zero is a valid ID. */
export function isValidTokenId(value: string): boolean {
  return /^(0|[1-9]\d{0,6})$/.test(value)
}

export function isAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value)
}

export const ownerOfCall = (tokenId: string) => SELECTOR_OWNER_OF + word(BigInt(tokenId))
export const tokenDetailsCall = (tokenId: string) => SELECTOR_TOKEN_DETAILS + word(BigInt(tokenId))
export const nfcDetailsCall = (nfcBytes32: string) => SELECTOR_NFC_DETAILS + nfcBytes32.replace(/^0x/, '').toLowerCase()
export const tokensOfCall = (owner: string) => SELECTOR_TOKENS_OF + owner.replace(/^0x/, '').toLowerCase().padStart(64, '0')

const hexWord = (value: number) => value.toString(16).padStart(64, '0')

/** ABI-encodes aggregate3 for `calls` to one contract, each allowed to fail. */
export function encodeAggregate3(target: string, calls: string[]): string {
  const address = target.replace(/^0x/, '').toLowerCase().padStart(64, '0')
  const tuples = calls.map(call => {
    const data = call.replace(/^0x/, '')
    const padded = data.padEnd(Math.ceil(data.length / 64) * 64, '0')
    // target, allowFailure = true, offset of the bytes, their length, the bytes
    return address + hexWord(1) + hexWord(0x60) + hexWord(data.length / 2) + padded
  })
  let offset = calls.length * 32
  const offsets = tuples.map(tuple => {
    const encoded = hexWord(offset)
    offset += tuple.length / 2
    return encoded
  })
  return SELECTOR_AGGREGATE3 + hexWord(0x20) + hexWord(calls.length) + offsets.join('') + tuples.join('')
}

/**
 * Decodes the (bool success, bytes returnData)[] answer of aggregate3. Each
 * entry is the raw hex result, or null where that call failed. Returns null
 * if the answer is not well formed for `expected` calls.
 */
export function decodeAggregate3(hex: string, expected: number): Array<string | null> | null {
  const data = hex.replace(/^0x/, '')
  if (!/^[0-9a-fA-F]*$/.test(data)) return null
  const limit = data.length / 2
  const numberAt = (byteOffset: number): number => {
    if (!Number.isSafeInteger(byteOffset) || byteOffset < 0 || byteOffset + 32 > limit) return NaN
    const value = BigInt('0x' + data.slice(byteOffset * 2, byteOffset * 2 + 64))
    return value > BigInt(limit) ? NaN : Number(value)
  }

  const arrayStart = numberAt(0)
  if (numberAt(arrayStart) !== expected) return null
  const base = arrayStart + 32
  const answers: Array<string | null> = []
  for (let index = 0; index < expected; index++) {
    const tupleStart = base + numberAt(base + index * 32)
    const success = numberAt(tupleStart)
    const bytesStart = tupleStart + numberAt(tupleStart + 32)
    const length = numberAt(bytesStart)
    if (Number.isNaN(success) || Number.isNaN(length) || bytesStart + 32 + length > limit) return null
    answers.push(success ? '0x' + data.slice((bytesStart + 32) * 2, (bytesStart + 32 + length) * 2) : null)
  }
  return answers
}

function hexToUtf8(hex: string): string {
  const bytes = new Uint8Array(hex.length / 2)
  for (let index = 0; index < bytes.length; index++) bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16)
  return new TextDecoder().decode(bytes)
}

export interface TokenDetails {
  tokenId: bigint
  /** The stored bytes32, lower-case with a 0x prefix. */
  nfcId: string
  tokenURI: string
  birthDate: bigint
}

/** Decodes the (uint256, bytes32, string, uint256) answer of tokenDetails and nfcDetails. */
export function decodeTokenDetails(hex: string): TokenDetails | null {
  const data = hex.replace(/^0x/, '')
  if (data.length < 64 * 5 || !/^[0-9a-fA-F]*$/.test(data)) return null
  const at = (index: number) => data.slice(index * 64, index * 64 + 64)
  const offset = Number(BigInt('0x' + at(2))) * 2
  if (!Number.isSafeInteger(offset) || offset + 64 > data.length) return null
  const length = Number(BigInt('0x' + data.slice(offset, offset + 64)))
  const start = offset + 64
  if (length > 2000 || start + length * 2 > data.length) return null
  return {
    tokenId: BigInt('0x' + at(0)),
    nfcId: '0x' + at(1).toLowerCase(),
    tokenURI: hexToUtf8(data.slice(start, start + length * 2)),
    birthDate: BigInt('0x' + at(3)),
  }
}

/** Decodes a single address answer (ownerOf). Null for a malformed or zero address. */
export function decodeAddress(hex: string): string | null {
  const data = hex.replace(/^0x/, '')
  if (data.length < 64 || !/^[0-9a-fA-F]*$/.test(data)) return null
  const address = data.slice(24, 64).toLowerCase()
  return /^0+$/.test(address) ? null : '0x' + address
}

/** Decodes a uint256[] answer (tokensOf) into decimal strings. Null when malformed. */
export function decodeUintArray(hex: string, maxLength = 50_000): string[] | null {
  const data = hex.replace(/^0x/, '')
  if (data.length < 128 || data.length % 64 !== 0 || !/^[0-9a-fA-F]*$/.test(data)) return null
  const offset = BigInt('0x' + data.slice(0, 64))
  if (offset !== BigInt(32)) return null
  const length = BigInt('0x' + data.slice(64, 128))
  if (length > BigInt(maxLength) || data.length !== 128 + Number(length) * 64) return null
  const values: string[] = []
  for (let index = 0; index < Number(length); index++) {
    values.push(BigInt('0x' + data.slice(128 + index * 64, 192 + index * 64)).toString())
  }
  return values
}

/* ------------------------------------------------------------------ */
/*  NFC IDs                                                           */
/* ------------------------------------------------------------------ */
// The contract keeps an NFC ID as bytes32 in one of two ways: the tag's bytes
// themselves ("042C0A8A9F6580" stored as 0x042c0a8a9f6580 then zeros), or the
// text of the ID, one character per byte. Both are padded with zero bytes.

/** The ID as typed or scanned, without separators or a 0x prefix, in upper case. */
export function normalizeNfcId(input: string): string {
  return input
    .trim()
    .replace(/^0x/i, '')
    .replace(/[\s:.-]/g, '')
    .toUpperCase()
}

/**
 * The bytes32 values an NFC ID may be stored as, most likely first. Empty
 * when the input cannot be an NFC ID (too short, too long, or not letters
 * and digits).
 */
export function nfcCandidates(input: string): string[] {
  const id = normalizeNfcId(input)
  if (id.length < 4 || id.length > 32 || !/^[0-9A-Z]+$/.test(id)) return []

  const asText =
    '0x' +
    Array.from(id, char => char.charCodeAt(0).toString(16).padStart(2, '0'))
      .join('')
      .padEnd(64, '0')
  const isHexBytes = /^[0-9A-F]+$/.test(id) && id.length % 2 === 0
  return isHexBytes ? ['0x' + id.toLowerCase().padEnd(64, '0'), asText] : [asText]
}

/**
 * The NFC ID as shown on the site: the text when the contract stores text,
 * otherwise the stored bytes as hex. Only whole zero bytes are padding, so an
 * ID whose last digit is 0 keeps it. (For an ID stored as raw bytes, a last
 * byte of 00 cannot be told apart from padding and is shown one byte short;
 * searching for it works either way.)
 */
export function displayNfcId(bytes32: string): string {
  const hex = bytes32.replace(/^0x/, '')
  if (!hex || /^0*$/.test(hex)) return ''
  const bytes = hex.replace(/(00)+$/, '')
  // Stored as text (how every Kaiju minted so far stores it): letters and digits only.
  const text = (bytes.match(/../g) ?? []).map(byte => String.fromCharCode(parseInt(byte, 16))).join('')
  if (text.length >= 4 && /^[0-9A-Za-z]+$/.test(text)) return text.toUpperCase()
  return bytes.toUpperCase()
}

/* ------------------------------------------------------------------ */
/*  Search box input                                                  */
/* ------------------------------------------------------------------ */

export type LookupQuery =
  | { kind: 'token'; tokenId: string }
  | { kind: 'nfc'; nfcId: string }
  | { kind: 'invalid' }

/**
 * What a search box entry means. Up to seven digits is a token ID; anything
 * longer made of digits is an NFC ID (tag IDs are at least eight characters),
 * as is any other run of letters and digits.
 */
export function classifyQuery(input: string): LookupQuery {
  const query = input.trim()
  if (/^\d{1,7}$/.test(query)) return { kind: 'token', tokenId: BigInt(query).toString() }
  if (nfcCandidates(query).length > 0) return { kind: 'nfc', nfcId: normalizeNfcId(query) }
  return { kind: 'invalid' }
}
