// A stand-in for the CryptoKaiju contract that behaves as the real one does
// (contracts-flat/CryptoKaiju.sol), for tests:
//   - ownerOf and tokenDetails reject a token that does not exist
//   - nfcDetails(nfc) answers tokenDetails(nfcIdToTokenId[nfc]), and that
//     mapping reads 0 for an unknown NFC ID
//   - burn removes the token and its NFC mapping
//   - tokensOf(owner) lists the owner's token IDs
import {
  SELECTOR_NFC_DETAILS,
  SELECTOR_OWNER_OF,
  SELECTOR_TOKEN_DETAILS,
  SELECTOR_TOKENS_OF,
  word,
} from '@/lib/kaijuAbi'
import type { CallMany } from '@/lib/kaijuLookup'

interface Token {
  nfc: string
  uri: string
  dob: number
  owner: string
}

const toHex = (text: string) => Array.from(new TextEncoder().encode(text), byte => byte.toString(16).padStart(2, '0')).join('')

/** An NFC ID stored as text, one character per byte (how the real contract stores them). */
export const nfcAsText = (id: string) => '0x' + toHex(id).padEnd(64, '0')
/** An NFC ID stored as its raw bytes. */
export const nfcAsBytes = (id: string) => '0x' + id.toLowerCase().padEnd(64, '0')

export const OWNER_A = '0x' + 'a1'.repeat(20)
export const OWNER_B = '0x' + 'b2'.repeat(20)

export class FakeKaijuContract {
  private readonly tokens = new Map<string, Token>()
  private readonly nfcToToken = new Map<string, string>()
  /** Every request made, as the list of calls it carried. */
  readonly requests: string[][] = []
  /** Set to make the chain unreachable. */
  failure: Error | null = null
  /** Set to make requests hang for ever. */
  hang = false

  mint(tokenId: number | string, token: Partial<Token> & { nfc: string }): this {
    const id = String(tokenId)
    this.tokens.set(id, { uri: `ipfs://meta-${id}`, dob: 1_600_000_000, owner: OWNER_A, ...token })
    this.nfcToToken.set(token.nfc.toLowerCase(), id)
    return this
  }

  burn(tokenId: number | string): this {
    const id = String(tokenId)
    const token = this.tokens.get(id)
    if (token) this.nfcToToken.delete(token.nfc.toLowerCase())
    this.tokens.delete(id)
    return this
  }

  private details(id: string): string | null {
    const token = this.tokens.get(id)
    if (!token) return null
    const uri = toHex(token.uri)
    return (
      '0x' +
      word(BigInt(id)) +
      token.nfc.replace(/^0x/, '').toLowerCase() +
      word(0x80) +
      word(token.dob) +
      word(uri.length / 2) +
      uri.padEnd(Math.ceil(uri.length / 64) * 64, '0')
    )
  }

  /** One read call: the raw answer, or null where the contract rejects it. */
  call(data: string): string | null {
    const selector = data.slice(0, 10)
    const argument = data.slice(10)
    if (selector === SELECTOR_OWNER_OF) {
      const token = this.tokens.get(BigInt('0x' + argument).toString())
      return token ? '0x' + token.owner.replace(/^0x/, '').toLowerCase().padStart(64, '0') : null
    }
    if (selector === SELECTOR_TOKEN_DETAILS) return this.details(BigInt('0x' + argument).toString())
    if (selector === SELECTOR_NFC_DETAILS) return this.details(this.nfcToToken.get('0x' + argument.toLowerCase()) ?? '0')
    if (selector === SELECTOR_TOKENS_OF) {
      const owner = '0x' + argument.slice(24).toLowerCase()
      const ids = [...this.tokens].filter(([, token]) => token.owner.toLowerCase() === owner).map(([id]) => id)
      return '0x' + word(0x20) + word(ids.length) + ids.map(id => word(BigInt(id))).join('')
    }
    return null
  }

  readonly callMany: CallMany = async calls => {
    this.requests.push(calls)
    if (this.hang) return new Promise(() => {})
    if (this.failure) throw this.failure
    return calls.map(call => this.call(call))
  }

  /**
   * The contract seen through Multicall3: takes the data of an aggregate3
   * call and returns its ABI-encoded (bool success, bytes returnData)[].
   */
  aggregate3(data: string): string {
    const body = data.replace(/^0x/, '').slice(8)
    const numberAt = (byte: number) => Number(BigInt('0x' + body.slice(byte * 2, byte * 2 + 64)))
    const base = numberAt(0) + 32
    const count = numberAt(base - 32)
    const calls: string[] = []
    for (let index = 0; index < count; index++) {
      const tuple = base + numberAt(base + index * 32)
      const bytes = tuple + numberAt(tuple + 64)
      const length = numberAt(bytes)
      calls.push('0x' + body.slice((bytes + 32) * 2, (bytes + 32 + length) * 2))
    }
    this.requests.push(calls)

    const tuples = calls.map(call => {
      const answer = this.call(call)
      const hex = (answer ?? '0x').slice(2)
      return word(answer ? 1 : 0) + word(0x40) + word(hex.length / 2) + hex.padEnd(Math.ceil(hex.length / 64) * 64, '0')
    })
    let offset = tuples.length * 32
    const offsets = tuples.map(tuple => {
      const encoded = word(offset)
      offset += tuple.length / 2
      return encoded
    })
    return '0x' + word(0x20) + word(tuples.length) + offsets.join('') + tuples.join('')
  }
}
