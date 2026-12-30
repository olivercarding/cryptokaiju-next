import { describe, expect, it } from 'vitest'
import {
  decodeAggregate3,
  encodeAggregate3,
  ethCallMany,
  MULTICALL3_ADDRESS,
  rpcCall,
  RpcUnavailableError,
} from '@/lib/server/ethRpc'
import {
  decodeTokenDetails,
  displayNfcId,
  fetchKaijuMetadata,
  ipfsPathOf,
  isValidTokenId,
  listKaijuTokenIds,
  lookupKaijuToken,
  traitsOf,
} from '@/lib/server/kaijuTokens'

const CID = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG'
const OWNER = '0x' + '30'.repeat(20)
const word = (value: number | bigint) => BigInt(value).toString(16).padStart(64, '0')
const asciiWord = (value: string) => Buffer.from(value, 'ascii').toString('hex').padEnd(64, '0')

function encodeDetails(tokenId: number, nfcWord: string, uri: string, dob: number): string {
  const uriHex = Buffer.from(uri, 'utf8').toString('hex')
  const padded = uriHex.padEnd(Math.ceil(uriHex.length / 64) * 64, '0')
  return '0x' + word(tokenId) + nfcWord + word(128) + word(dob) + word(uri.length) + padded
}

interface Chain {
  tokens: Record<number, { owner: string; nfc: string; uri: string; dob: number }>
  metadata: Record<string, unknown>
  failing: Set<string> // hostnames that answer with a rate-limit error
  down: Set<string> // hostnames that do not answer
  requests: string[]
  inits: RequestInit[]
}

function chain(overrides: Partial<Chain> = {}): Chain {
  return {
    tokens: {
      0: { owner: OWNER, nfc: asciiWord('04AAAAAAAAAA00'), uri: CID, dob: 1540000000 },
      1: { owner: OWNER, nfc: asciiWord('040D44A2EE5B80'), uri: `ipfs://${CID}`, dob: 1541000000 },
      7: { owner: OWNER, nfc: word(0), uri: '', dob: 0 },
    },
    metadata: {
      [CID]: { name: 'Genesis', description: 'The first Kaiju.', image: `ipfs://${CID}/art.png`, attributes: { batch: ' Genesis ', colour: 'Green', dob: 1541000000 } },
    },
    failing: new Set(),
    down: new Set(),
    requests: [],
    inits: [],
    ...overrides,
  }
}

function answer(state: Chain, call: { params: [{ data: string }] }) {
  const data = call.params[0].data
  const selector = data.slice(0, 10)
  const arg = data.length > 10 ? Number(BigInt('0x' + data.slice(10))) : 0
  const ids = Object.keys(state.tokens).map(Number).sort((a, b) => a - b)
  const revert = { error: { code: 3, message: 'execution reverted' } }
  if (selector === '0x18160ddd') return { result: '0x' + word(ids.length) }
  if (selector === '0x4f6ccce7') return arg < ids.length ? { result: '0x' + word(ids[arg]) } : revert
  const token = state.tokens[arg]
  if (!token) return revert
  if (selector === '0x6352211e') return { result: '0x' + token.owner.slice(2).padStart(64, '0') }
  if (selector === '0xfc314e31') return { result: encodeDetails(arg, token.nfc, token.uri, token.dob) }
  return revert
}

// The Multicall3 side of the fake, written independently of the code under test.
function readAggregate3Calls(data: string): string[] {
  const body = data.slice(10)
  const numberAt = (byte: number) => Number(BigInt('0x' + body.slice(byte * 2, byte * 2 + 64)))
  const start = numberAt(0)
  const count = numberAt(start)
  const base = start + 32
  return Array.from({ length: count }, (_, i) => {
    const tuple = base + numberAt(base + i * 32)
    const bytes = tuple + numberAt(tuple + 64)
    return '0x' + body.slice((bytes + 32) * 2, (bytes + 32 + numberAt(bytes)) * 2)
  })
}

function writeAggregate3Results(results: Array<{ result?: string; error?: unknown }>): string {
  const tuples = results.map(({ result }) => {
    const data = (result ?? '0x').slice(2)
    return word(result ? 1 : 0) + word(0x40) + word(data.length / 2) + data.padEnd(Math.ceil(data.length / 64) * 64, '0')
  })
  let offset = results.length * 32
  const offsets = tuples.map(tuple => {
    const encoded = word(offset)
    offset += tuple.length / 2
    return encoded
  })
  return '0x' + word(0x20) + word(results.length) + offsets.join('') + tuples.join('')
}

function fakeFetch(state: Chain): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    state.requests.push(url.href)
    state.inits.push(init ?? {})
    const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
    if (state.down.has(url.hostname)) throw new Error('network down')

    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body))
      if (state.failing.has(url.hostname)) {
        return respond({ jsonrpc: '2.0', id: body.id, error: { code: 15, message: 'rate limit' } })
      }
      const { to, data } = body.params[0] as { to: string; data: string }
      if (to !== MULTICALL3_ADDRESS) return respond({ jsonrpc: '2.0', id: body.id, ...answer(state, body) })
      const results = readAggregate3Calls(data).map(callData => answer(state, { params: [{ data: callData }] }))
      return respond({ jsonrpc: '2.0', id: body.id, result: writeAggregate3Results(results) })
    }

    const path = url.pathname.split('/ipfs/')[1]
    return path in state.metadata ? respond(state.metadata[path]) : respond({}, 404)
  }) as typeof fetch
}

describe('lookupKaijuToken', () => {
  it('returns the token with its metadata', async () => {
    const result = await lookupKaijuToken('1', fakeFetch(chain()))
    expect(result).toEqual({
      status: 'found',
      token: {
        tokenId: '1',
        nfcId: '040D44A2EE5B80',
        owner: OWNER,
        tokenURI: `ipfs://${CID}`,
        birthDate: 1541000000,
        batch: 'Genesis',
        metadata: expect.objectContaining({ name: 'Genesis', image: `ipfs://${CID}/art.png` }),
      },
    })
  })

  it('knows token 0 exists', async () => {
    const result = await lookupKaijuToken('0', fakeFetch(chain()))
    expect(result.status).toBe('found')
  })

  it('reports burned and never-minted tokens as not found', async () => {
    expect(await lookupKaijuToken('3', fakeFetch(chain()))).toEqual({ status: 'not_found' })
    expect(await lookupKaijuToken('999999', fakeFetch(chain()))).toEqual({ status: 'not_found' })
  })

  it('rejects malformed IDs without touching the network', async () => {
    const state = chain()
    for (const id of ['', 'abc', '-1', '1.5', '01', '1e3', '12345678', ' 1']) {
      expect(await lookupKaijuToken(id, fakeFetch(state))).toEqual({ status: 'not_found' })
    }
    expect(state.requests).toEqual([])
  })

  it('raises an outage, never "not found", when the chain cannot be read', async () => {
    const allDown = chain({ down: new Set(['ethereum-rpc.publicnode.com', 'eth.drpc.org']) })
    await expect(lookupKaijuToken('1', fakeFetch(allDown))).rejects.toBeInstanceOf(RpcUnavailableError)

    const allLimited = chain({ failing: new Set(['ethereum-rpc.publicnode.com', 'eth.drpc.org']) })
    await expect(lookupKaijuToken('3', fakeFetch(allLimited))).rejects.toBeInstanceOf(RpcUnavailableError)
  })

  it('moves to the next endpoint when one is rate limited', async () => {
    const state = chain({ failing: new Set(['ethereum-rpc.publicnode.com']) })
    expect((await lookupKaijuToken('1', fakeFetch(state))).status).toBe('found')
    expect(await lookupKaijuToken('3', fakeFetch(state))).toEqual({ status: 'not_found' })
  })

  it('still returns the token when its metadata cannot be read or does not exist', async () => {
    const noFile = await lookupKaijuToken('1', fakeFetch(chain({ metadata: {} })))
    expect(noFile).toMatchObject({ status: 'found', token: { tokenId: '1', metadata: null } })

    const noUri = await lookupKaijuToken('7', fakeFetch(chain()))
    expect(noUri).toMatchObject({ status: 'found', token: { tokenId: '7', nfcId: '', tokenURI: '', metadata: null } })
  })

  it('marks requests no-store by default and leaves that to the caller when managed', async () => {
    const plain = chain()
    await lookupKaijuToken('1', fakeFetch(plain))
    expect(plain.inits.length).toBeGreaterThan(1)
    expect(plain.inits.every(init => init.cache === 'no-store')).toBe(true)

    const managed = chain()
    await lookupKaijuToken('1', fakeFetch(managed), 'managed')
    expect(managed.inits.length).toBeGreaterThan(1)
    expect(managed.inits.every(init => !('cache' in init) && !('next' in init))).toBe(true)
  })

  it('passes on a framework rendering signal instead of treating it as an outage', async () => {
    const signal = Object.assign(new Error('dynamic'), { digest: 'DYNAMIC_SERVER_USAGE' })
    const throwing = (async () => {
      throw signal
    }) as unknown as typeof fetch
    await expect(lookupKaijuToken('1', throwing)).rejects.toBe(signal)
    await expect(listKaijuTokenIds(throwing)).rejects.toBe(signal)
    await expect(rpcCall('eth_blockNumber', [], throwing)).rejects.toBe(signal)
    await expect(fetchKaijuMetadata(CID, throwing)).rejects.toBe(signal)
  })
})

describe('listKaijuTokenIds', () => {
  it('lists exactly the tokens that exist, in order', async () => {
    expect(await listKaijuTokenIds(fakeFetch(chain()))).toEqual(['0', '1', '7'])
  })

  it('pages through large collections', async () => {
    const tokens: Chain['tokens'] = {}
    for (let id = 1; id <= 450; id++) if (id % 50 !== 0) tokens[id] = { owner: OWNER, nfc: word(0), uri: '', dob: 0 }
    const state = chain({ tokens })
    const ids = await listKaijuTokenIds(fakeFetch(state))
    expect(ids).toHaveLength(441)
    expect(ids).not.toContain('50')
    expect(ids[ids.length - 1]).toBe('449')
    expect(state.requests).toHaveLength(3) // supply + two chunks of up to 400
  })

  it('raises an outage when the chain cannot be read', async () => {
    const state = chain({ down: new Set(['ethereum-rpc.publicnode.com', 'eth.drpc.org']) })
    await expect(listKaijuTokenIds(fakeFetch(state))).rejects.toBeInstanceOf(RpcUnavailableError)
  })
})

describe('rpc helpers', () => {
  it('rpcCall returns a revert as an answer but not a rate limit', async () => {
    const data = '0x6352211e' + word(3)
    const reverted = await rpcCall('eth_call', [{ to: '0x0', data }, 'latest'], fakeFetch(chain()))
    expect(reverted.error?.code).toBe(3)

    const limited = chain({ failing: new Set(['ethereum-rpc.publicnode.com', 'eth.drpc.org']) })
    await expect(rpcCall('eth_call', [{ to: '0x0', data }, 'latest'], fakeFetch(limited))).rejects.toBeInstanceOf(RpcUnavailableError)
  })

  it('ethCallMany keeps answers in the order asked', async () => {
    const calls = ['0x6352211e' + word(1), '0x6352211e' + word(3), '0x18160ddd']
    const answers = await ethCallMany('0x0', calls, fakeFetch(chain()))
    expect(answers[0]).toBe('0x' + OWNER.slice(2).padStart(64, '0'))
    expect(answers[1]).toBeNull()
    expect(answers[2]).toBe('0x' + word(3))
    expect(await ethCallMany('0x0', [], fakeFetch(chain()))).toEqual([])
  })

  it('encodes aggregate3 as the ABI specifies', () => {
    const target = '0x102c527714ab7e652630cac7a30abb482b041fd0'
    // Reference encoding of aggregate3([(target, true, 0x18160ddd)]).
    expect(encodeAggregate3(target, ['0x18160ddd'])).toBe(
      '0x82ad56cb' +
        word(0x20) + // offset of the array
        word(1) + // one call
        word(0x20) + // offset of the first tuple
        target.slice(2).padStart(64, '0') +
        word(1) + // allowFailure
        word(0x60) + // offset of the bytes
        word(4) + // their length
        '18160ddd'.padEnd(64, '0')
    )
  })

  it('refuses answers that are not well formed', () => {
    const good = writeAggregate3Results([{ result: '0x' + word(7) }, {}])
    expect(decodeAggregate3(good, 2)).toEqual(['0x' + word(7), null])
    expect(decodeAggregate3(good, 3)).toBeNull()
    expect(decodeAggregate3(good.slice(0, -40), 2)).toBeNull()
    expect(decodeAggregate3('0x', 1)).toBeNull()
    expect(decodeAggregate3('0xzz', 1)).toBeNull()
    expect(decodeAggregate3('0x' + word(0x20) + word(1) + 'f'.repeat(64), 1)).toBeNull()
  })
})

describe('decoding and metadata', () => {
  it('decodes tokenDetails', () => {
    const hex = encodeDetails(1713, asciiWord('04A1B2C3D4E5F6'), `${CID}/meta.json`, 1700000000)
    expect(decodeTokenDetails(hex)).toEqual({
      tokenId: BigInt(1713),
      nfcId: '0x' + asciiWord('04A1B2C3D4E5F6'),
      tokenURI: `${CID}/meta.json`,
      birthDate: BigInt(1700000000),
    })
    expect(decodeTokenDetails('0x')).toBeNull()
    expect(decodeTokenDetails('0x' + word(1) + word(0) + word(99999) + word(0) + word(0))).toBeNull()
  })

  it('shows NFC IDs the way the rest of the site does', () => {
    expect(displayNfcId('0x' + asciiWord('040D44A2EE5B80'))).toBe('040D44A2EE5B80')
    expect(displayNfcId('0x04a1b2c3'.padEnd(66, '0'))).toBe('04A1B2C3')
    expect(displayNfcId('0x' + word(0))).toBe('')
  })

  it('accepts IPFS addresses only', () => {
    expect(ipfsPathOf(CID)).toBe(CID)
    expect(ipfsPathOf(`ipfs://${CID}/1.json`)).toBe(`${CID}/1.json`)
    expect(ipfsPathOf(`https://gateway.example/ipfs/${CID}?x=1`)).toBe(CID)
    expect(ipfsPathOf('https://example.com/metadata/1.json')).toBeNull()
    expect(ipfsPathOf(`${CID}/../../etc/passwd`)).toBeNull()
    expect(ipfsPathOf('')).toBeNull()
  })

  it('falls back through gateways and ignores unusable files', async () => {
    const state = chain({ down: new Set(['cryptokaiju.mypinata.cloud']) })
    expect((await fetchKaijuMetadata(CID, fakeFetch(state)))?.name).toBe('Genesis')
    expect(state.requests).toHaveLength(2)

    expect(await fetchKaijuMetadata(CID, fakeFetch(chain({ metadata: { [CID]: ['not', 'an', 'object'] } })))).toBeNull()
    expect(await fetchKaijuMetadata(CID, fakeFetch(chain({ metadata: { [CID]: { description: 'no name' } } })))).toBeNull()
    expect(await fetchKaijuMetadata('https://example.com/x.json', fakeFetch(chain()))).toBeNull()
  })

  it('flattens traits from either metadata shape', () => {
    const base = { name: 'x', description: '', image: '' }
    expect(traitsOf({ ...base, attributes: { colour: 'Green', count: 3, nested: { a: 1 }, empty: '' } })).toEqual([
      { trait_type: 'colour', value: 'Green' },
      { trait_type: 'count', value: '3' },
    ])
    expect(traitsOf({ ...base, attributes: [{ trait_type: 'Batch', value: 'Genesis' }, { value: 'orphan' }, null] })).toEqual([
      { trait_type: 'Batch', value: 'Genesis' },
    ])
    expect(traitsOf(null)).toEqual([])
  })

  it('validates token IDs', () => {
    expect(['0', '1', '1713', '9999999'].every(isValidTokenId)).toBe(true)
    expect(['', '00', '01', '-1', '1.0', 'x', '10000000'].some(isValidTokenId)).toBe(false)
  })
})
