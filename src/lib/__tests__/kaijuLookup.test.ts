import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  classifyQuery,
  decodeAddress,
  decodeAggregate3,
  decodeUintArray,
  displayNfcId,
  encodeAggregate3,
  isValidTokenId,
  KAIJU_NFT_ADDRESS,
  nfcCandidates,
  normalizeNfcId,
  ownerOfCall,
  tokenDetailsCall,
} from '@/lib/kaijuAbi'
import {
  CALLS_PER_REQUEST,
  CancelledError,
  ChainUnavailableError,
  InvalidLookupError,
  mapPool,
  readToken,
  readTokenByNfc,
  readTokensOfOwner,
  runWithRetry,
  searchChain,
  withTimeout,
} from '@/lib/kaijuLookup'
import { FakeKaijuContract, OWNER_A, OWNER_B, nfcAsBytes, nfcAsText } from './fakeKaijuContract'

// IDs in the shapes the real contract holds: 14 characters, stored as text, ending in 0.
const NFC_ZERO = '042546AAE25680' // token 0
const NFC_1600 = '045717BA4E6E80'
const NFC_DIGITS = '04123456789010' // digits only, and ends in 0

function contract() {
  return new FakeKaijuContract()
    .mint(0, { nfc: nfcAsText(NFC_ZERO), owner: OWNER_B })
    .mint(7, { nfc: nfcAsText(NFC_DIGITS) })
    .mint(1600, { nfc: nfcAsText(NFC_1600), uri: 'ipfs://QmMeta1600', dob: 1_555_000_000 })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('looking a token up by ID', () => {
  it('returns what the contract holds, in one request', async () => {
    const chain = contract()
    expect(await readToken(chain.callMany, '1600')).toEqual({
      tokenId: '1600',
      nfcId: NFC_1600,
      owner: OWNER_A,
      tokenURI: 'ipfs://QmMeta1600',
      birthDate: 1_555_000_000,
    })
    expect(chain.requests).toEqual([[ownerOfCall('1600'), tokenDetailsCall('1600')]])
  })

  it('finds token 0', async () => {
    expect(await readToken(contract().callMany, '0')).toMatchObject({ tokenId: '0', nfcId: NFC_ZERO, owner: OWNER_B })
  })

  it('says a token that was never minted does not exist', async () => {
    expect(await readToken(contract().callMany, '9999')).toBeNull()
  })

  it('says a burned token does not exist, by ID and by its old NFC ID', async () => {
    const chain = contract().burn(1600)
    expect(await readToken(chain.callMany, '1600')).toBeNull()
    // The contract now answers this NFC ID with token 0's details.
    expect(await readTokenByNfc(chain.callMany, NFC_1600)).toBeNull()
  })

  it('never reports an outage as "does not exist"', async () => {
    const chain = contract()
    chain.failure = new TypeError('Failed to fetch')
    await expect(readToken(chain.callMany, '1600')).rejects.toBeInstanceOf(ChainUnavailableError)
    await expect(readTokenByNfc(chain.callMany, NFC_1600)).rejects.toBeInstanceOf(ChainUnavailableError)
    await expect(readTokensOfOwner(chain.callMany, OWNER_A)).rejects.toBeInstanceOf(ChainUnavailableError)
  })

  it('treats a short or garbled answer as an outage', async () => {
    await expect(readToken(async () => ['0x'], '1600')).rejects.toBeInstanceOf(ChainUnavailableError)
    await expect(readToken(async () => ['0x' + 'a1'.repeat(32), '0x1234'], '1600')).rejects.toBeInstanceOf(
      ChainUnavailableError
    )
  })

  it.each(['1.5', '-1', '01', '1e3', 'abc', '', ' ', '0x10', '12345678', '१२'])(
    'rejects the non-integer ID %j without asking the chain',
    async id => {
      const chain = contract()
      await expect(readToken(chain.callMany, id)).rejects.toBeInstanceOf(InvalidLookupError)
      expect(chain.requests).toEqual([])
      expect(isValidTokenId(id)).toBe(false)
    }
  )
})

describe('a chain request that never answers', () => {
  it('gives up after the time limit and reports an outage', async () => {
    vi.useFakeTimers()
    const chain = contract()
    chain.hang = true
    const limited = (calls: string[]) => withTimeout(chain.callMany(calls), 8000, 'The blockchain request')

    const lookup = readToken(limited, '1600')
    const outcome = expect(lookup).rejects.toThrow(/timed out after 8000 ms/)
    await vi.advanceTimersByTimeAsync(7999)
    await vi.advanceTimersByTimeAsync(1)
    await outcome
    await expect(lookup).rejects.toBeInstanceOf(ChainUnavailableError)
  })

  it('does not interfere with an answer that arrives in time', async () => {
    vi.useFakeTimers()
    await expect(withTimeout(Promise.resolve('ok'), 1000)).resolves.toBe('ok')
    await expect(withTimeout(Promise.reject(new Error('boom')), 1000)).rejects.toThrow('boom')
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('looking a token up by NFC ID', () => {
  it('finds token 0 by its NFC ID', async () => {
    expect(await readTokenByNfc(contract().callMany, NFC_ZERO)).toMatchObject({ tokenId: '0', nfcId: NFC_ZERO })
  })

  it('does not mistake token 0 for a match when the NFC ID is unknown', async () => {
    // For an unknown ID the contract returns token 0's details.
    expect(await readTokenByNfc(contract().callMany, '04FFFFFFFFFFFF')).toBeNull()
  })

  it('says "not found" for an unknown NFC ID when token 0 does not exist either', async () => {
    const chain = contract().burn(0)
    expect(await readTokenByNfc(chain.callMany, '04FFFFFFFFFFFF')).toBeNull()
  })

  it('keeps the final 0 of an NFC ID, stored as text or as bytes', async () => {
    expect(displayNfcId(nfcAsText(NFC_1600))).toBe(NFC_1600)
    expect(displayNfcId(nfcAsBytes(NFC_1600))).toBe(NFC_1600)
    expect(displayNfcId(nfcAsText('04A1B2C3D4E500'))).toBe('04A1B2C3D4E500')
    expect(displayNfcId('0x' + '0'.repeat(64))).toBe('')

    const chain = new FakeKaijuContract().mint(5, { nfc: nfcAsText(NFC_1600) }).mint(6, { nfc: nfcAsBytes('04A1B2C3D4E5F0') })
    expect(await readTokenByNfc(chain.callMany, NFC_1600)).toMatchObject({ tokenId: '5', nfcId: NFC_1600 })
    expect(await readTokenByNfc(chain.callMany, '04A1B2C3D4E5F0')).toMatchObject({ tokenId: '6', nfcId: '04A1B2C3D4E5F0' })
  })

  it('accepts the ID as people type or scan it', async () => {
    const chain = contract()
    for (const typed of [' 045717ba4e6e80 ', '04:57:17:BA:4E:6E:80', '0x045717BA4E6E80', '04 57 17 BA 4E 6E 80', '04-57-17-ba-4e-6e-80']) {
      expect(normalizeNfcId(typed)).toBe(NFC_1600)
      expect(await readTokenByNfc(chain.callMany, typed), typed).toMatchObject({ tokenId: '1600' })
    }
  })

  it('asks for both ways the ID may be stored in a single request', async () => {
    const chain = contract()
    await readTokenByNfc(chain.callMany, '04FFFFFFFFFFFF')
    expect(chain.requests).toHaveLength(1)
    expect(chain.requests[0]).toHaveLength(2)
    expect(nfcCandidates('04FFFFFFFFFFFF')).toEqual([nfcAsBytes('04FFFFFFFFFFFF'), nfcAsText('04FFFFFFFFFFFF')])
    // An ID with letters beyond F can only be text.
    expect(nfcCandidates('KAIJU123')).toEqual([nfcAsText('KAIJU123')])
  })

  it.each(['', 'abc', '04!!', 'x'.repeat(33), '<script>'])('rejects %j without asking the chain', async id => {
    const chain = contract()
    await expect(readTokenByNfc(chain.callMany, id)).rejects.toBeInstanceOf(InvalidLookupError)
    expect(chain.requests).toEqual([])
  })
})

describe('the search box', () => {
  it('reads up to seven digits as a token ID and longer runs of digits as an NFC ID', () => {
    expect(classifyQuery('1600')).toEqual({ kind: 'token', tokenId: '1600' })
    expect(classifyQuery(' 0 ')).toEqual({ kind: 'token', tokenId: '0' })
    expect(classifyQuery('007')).toEqual({ kind: 'token', tokenId: '7' })
    expect(classifyQuery(NFC_DIGITS)).toEqual({ kind: 'nfc', nfcId: NFC_DIGITS })
    expect(classifyQuery('045717ba4e6e80')).toEqual({ kind: 'nfc', nfcId: NFC_1600 })
    expect(classifyQuery('')).toEqual({ kind: 'invalid' })
    expect(classifyQuery('1.5')).toEqual({ kind: 'invalid' })
    expect(classifyQuery('?')).toEqual({ kind: 'invalid' })
  })

  it('finds a Kaiju whose NFC ID is all digits', async () => {
    const chain = contract()
    expect(await searchChain(chain.callMany, NFC_DIGITS)).toMatchObject({ kind: 'nfc', token: { tokenId: '7', nfcId: NFC_DIGITS } })
    expect(await searchChain(chain.callMany, '7')).toMatchObject({ kind: 'token', token: { tokenId: '7' } })
    expect(await searchChain(chain.callMany, '0')).toMatchObject({ kind: 'token', token: { tokenId: '0' } })
    expect(await searchChain(chain.callMany, '2')).toEqual({ kind: 'token', token: null })
    await expect(searchChain(chain.callMany, 'no such thing!')).rejects.toBeInstanceOf(InvalidLookupError)
  })
})

describe("a wallet's collection", () => {
  it('lists every Kaiju of a wallet that holds more than 1,000', async () => {
    const chain = new FakeKaijuContract()
    for (let id = 0; id < 1500; id++) chain.mint(id, { nfc: nfcAsText(`04${String(id).padStart(12, '0')}`), owner: OWNER_A })
    chain.mint(5000, { nfc: nfcAsText('04AAAAAAAAAAAA'), owner: OWNER_B })

    const tokens = await readTokensOfOwner(chain.callMany, OWNER_A.toUpperCase().replace('0X', '0x'))
    expect(tokens).toHaveLength(1500)
    expect(tokens[0]).toMatchObject({ tokenId: '0', owner: OWNER_A })
    expect(tokens[1499]).toMatchObject({ tokenId: '1499', nfcId: '04000000001499' })
    expect(new Set(tokens.map(token => token.tokenId)).size).toBe(1500)

    // One request for the list, then the details in bounded batches.
    expect(chain.requests).toHaveLength(1 + Math.ceil(1500 / CALLS_PER_REQUEST))
    expect(Math.max(...chain.requests.map(request => request.length))).toBeLessThanOrEqual(CALLS_PER_REQUEST)
  })

  it('is empty for a wallet with none, and skips a token burned mid-read', async () => {
    const chain = contract()
    expect(await readTokensOfOwner(chain.callMany, '0x' + 'c3'.repeat(20))).toEqual([])

    const racing = async (calls: string[]) => {
      const answers = await chain.callMany(calls)
      if (calls.length === 1) chain.burn(7) // burned between the list and the details
      return answers
    }
    expect((await readTokensOfOwner(racing, OWNER_A)).map(token => token.tokenId)).toEqual(['1600'])
  })

  it.each(['', '0x123', 'vitalik.eth', OWNER_A + '00'])('rejects the address %j', async address => {
    const chain = contract()
    await expect(readTokensOfOwner(chain.callMany, address)).rejects.toBeInstanceOf(InvalidLookupError)
    expect(chain.requests).toEqual([])
  })
})

describe('loading many things at once', () => {
  it('runs a bounded number at a time and keeps the order', async () => {
    let running = 0
    let most = 0
    const results = await mapPool([...Array(40).keys()], 6, async item => {
      most = Math.max(most, ++running)
      await new Promise(resolve => setTimeout(resolve, 1))
      running--
      return item * 2
    })
    expect(most).toBe(6)
    expect(results).toEqual([...Array(40).keys()].map(item => item * 2))
    expect(await mapPool([], 6, async () => 1)).toEqual([])
  })
})

describe('retrying', () => {
  const options = { retries: 1, delayMs: 2000, shouldRetry: () => true, sleep: async () => {} }

  it('stops after the allowed number of attempts instead of looping', async () => {
    const task = vi.fn(async () => {
      throw new ChainUnavailableError()
    })
    await expect(runWithRetry(task, options)).rejects.toBeInstanceOf(ChainUnavailableError)
    expect(task).toHaveBeenCalledTimes(2)
  })

  it('does not retry an answer such as "not found"', async () => {
    const task = vi.fn(async () => {
      throw new Error('not found')
    })
    await expect(runWithRetry(task, { ...options, shouldRetry: () => false })).rejects.toThrow('not found')
    expect(task).toHaveBeenCalledTimes(1)
  })

  it('returns as soon as an attempt succeeds', async () => {
    const task = vi.fn().mockRejectedValueOnce(new ChainUnavailableError()).mockResolvedValue('ok')
    await expect(runWithRetry(task, options)).resolves.toBe('ok')
    expect(task).toHaveBeenCalledTimes(2)
  })

  it('makes no further attempt once cancelled (the page was left)', async () => {
    let cancelled = false
    const task = vi.fn(async () => {
      throw new ChainUnavailableError()
    })
    const run = runWithRetry(task, {
      ...options,
      retries: 5,
      isCancelled: () => cancelled,
      sleep: async () => {
        cancelled = true
      },
    })
    await expect(run).rejects.toBeInstanceOf(CancelledError)
    expect(task).toHaveBeenCalledTimes(1)
  })
})

describe('encoding', () => {
  it('round-trips calls through the Multicall3 format', () => {
    const chain = contract()
    const calls = [ownerOfCall('1600'), tokenDetailsCall('1600'), tokenDetailsCall('9999')]
    const answers = decodeAggregate3(chain.aggregate3(encodeAggregate3(KAIJU_NFT_ADDRESS, calls)), calls.length)
    expect(chain.requests).toEqual([calls])
    expect(answers).toEqual(calls.map(call => chain.call(call)))
    expect(answers?.[2]).toBeNull()
  })

  it('reads addresses and lists defensively', () => {
    expect(decodeAddress('0x' + OWNER_A.slice(2).padStart(64, '0'))).toBe(OWNER_A)
    expect(decodeAddress('0x' + '0'.repeat(64))).toBeNull()
    expect(decodeAddress('0x1234')).toBeNull()
    expect(decodeUintArray('0x' + '0'.repeat(62) + '20' + '0'.repeat(64))).toEqual([])
    expect(decodeUintArray('0x' + '0'.repeat(62) + '20' + '0'.repeat(63) + '2' + '0'.repeat(63) + '5')).toBeNull()
    expect(decodeUintArray('0x')).toBeNull()
  })
})
