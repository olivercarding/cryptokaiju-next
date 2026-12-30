import { describe, expect, it } from 'vitest'
import { RpcUnavailableError } from '@/lib/server/ethRpc'
import { checkTokenOwnership, nfcIdCandidates, readableNfcId, usdToWei, verifyShippingPayment, weiToEthString } from '@/lib/server/paymentVerification'
import { createFetch, createState, shippingPayment } from '@/test/fakeNetwork'

const TX = '0x' + '11'.repeat(32)
const WALLET = '0x' + 'aa'.repeat(20)
const OTHER = '0x' + 'bb'.repeat(20)
const NFC = '0x' + '04a1b2c3'.padEnd(64, '0')

const verify = (state: ReturnType<typeof createState>, expectedUSD = 15) =>
  verifyShippingPayment({ transactionHash: TX, walletAddress: WALLET, expectedUSD }, { fetchImpl: createFetch(state) })

describe('amount helpers', () => {
  it('converts USD to wei at a given price', () => {
    expect(usdToWei(15, 3000)).toBe(BigInt('5000000000000000')) // 0.005 ETH
    expect(usdToWei(15, 0)).toBe(BigInt(0))
  })

  it('formats wei as ETH', () => {
    expect(weiToEthString(BigInt('5000000000000000'))).toBe('0.005000')
    expect(weiToEthString(BigInt('1234567890000000000'))).toBe('1.234567')
  })
})

describe('verifyShippingPayment', () => {
  it('accepts a confirmed payment of the right amount from the ordering wallet', async () => {
    const state = createState({ transactions: { [TX]: shippingPayment(WALLET, 0.005) } })
    const result = await verify(state)
    expect(result).toMatchObject({ outcome: 'accepted', paidEth: '0.005000', ethPriceUSD: 3000, reviewReasons: [] })
  })

  it('accepts a payment within the tolerance for price movement', async () => {
    const state = createState({ transactions: { [TX]: shippingPayment(WALLET, 0.0046) } }) // 92% of expected
    const result = await verify(state)
    expect(result).toMatchObject({ outcome: 'accepted', reviewReasons: [] })
  })

  it('accepts but flags an underpayment for review', async () => {
    const state = createState({ transactions: { [TX]: shippingPayment(WALLET, 0.001) } })
    const result = await verify(state)
    expect(result.outcome).toBe('accepted')
    if (result.outcome === 'accepted') expect(result.reviewReasons.join(' ')).toContain('expected about')
  })

  it('accepts but flags for review when the price feed is down', async () => {
    const state = createState({ transactions: { [TX]: shippingPayment(WALLET, 0.005) }, ethPriceUSD: null })
    const result = await verify(state)
    expect(result).toMatchObject({ outcome: 'accepted', ethPriceUSD: null })
    if (result.outcome === 'accepted') expect(result.reviewReasons).toHaveLength(1)
  })

  it('rejects a transaction that does not exist', async () => {
    expect(await verify(createState())).toEqual({ outcome: 'rejected', code: 'not_found' })
  })

  it('rejects a payment that is still pending', async () => {
    const state = createState({ transactions: { [TX]: shippingPayment(WALLET, 0.005, 'pending') } })
    expect(await verify(state)).toEqual({ outcome: 'rejected', code: 'pending' })
  })

  it('rejects a payment that reverted', async () => {
    const state = createState({ transactions: { [TX]: shippingPayment(WALLET, 0.005, 'reverted') } })
    expect(await verify(state)).toEqual({ outcome: 'rejected', code: 'failed' })
  })

  it('rejects a transaction sent somewhere else', async () => {
    const state = createState({ transactions: { [TX]: { ...shippingPayment(WALLET, 0.005), to: OTHER } } })
    expect(await verify(state)).toEqual({ outcome: 'rejected', code: 'wrong_recipient' })
  })

  it('rejects a contract creation', async () => {
    const state = createState({ transactions: { [TX]: { ...shippingPayment(WALLET, 0.005), to: null } } })
    expect(await verify(state)).toEqual({ outcome: 'rejected', code: 'wrong_recipient' })
  })

  it("rejects someone else's payment", async () => {
    const state = createState({ transactions: { [TX]: shippingPayment(OTHER, 0.005) } })
    expect(await verify(state)).toEqual({ outcome: 'rejected', code: 'wrong_sender' })
  })

  it('throws when the chain cannot be read, so the caller can ask for a retry', async () => {
    await expect(verify(createState({ rpcDown: true }))).rejects.toBeInstanceOf(RpcUnavailableError)
  })
})

describe('checkTokenOwnership', () => {
  it('returns no reasons, and the token ID, when the wallet owns the token', async () => {
    const state = createState({ tokens: { [NFC]: { tokenId: 7, owner: WALLET } } })
    expect(await checkTokenOwnership([NFC], WALLET, createFetch(state))).toEqual({ reasons: [], tokenIds: { [NFC]: '7' } })
  })

  it('finds a token from the short code printed on the tag', async () => {
    const onChain = '0x' + Buffer.from('04A1B2C3', 'ascii').toString('hex').padEnd(64, '0')
    const state = createState({ tokens: { [onChain]: { tokenId: 9, owner: WALLET } } })
    const result = await checkTokenOwnership(['04a1b2c3'], WALLET, createFetch(state))
    expect(result).toEqual({ reasons: [], tokenIds: { '04a1b2c3': '9' } })
  })

  it('flags a token owned by another wallet', async () => {
    const state = createState({ tokens: { [NFC]: { tokenId: 7, owner: OTHER } } })
    const { reasons } = await checkTokenOwnership([NFC], WALLET, createFetch(state))
    expect(reasons).toHaveLength(1)
    expect(reasons[0]).toContain('does not own token #7')
  })

  it('flags an NFC ID that is not on-chain', async () => {
    const { reasons } = await checkTokenOwnership([NFC], WALLET, createFetch(createState()))
    expect(reasons[0]).toContain('not found')
  })

  it('flags, rather than throws, when the format is unknown or the chain is down', async () => {
    const tooLong = 'x'.repeat(40)
    expect((await checkTokenOwnership([tooLong], WALLET, createFetch(createState()))).reasons[0]).toContain('not in a recognised format')
    expect((await checkTokenOwnership([NFC], WALLET, createFetch(createState({ rpcDown: true })))).reasons[0]).toContain('could not be checked')
  })
})

describe('NFC ID helpers', () => {
  it('lists the on-chain forms of an ID', () => {
    expect(nfcIdCandidates(NFC)).toEqual([NFC])
    expect(nfcIdCandidates(NFC.slice(2).toUpperCase())).toEqual([NFC])
    expect(nfcIdCandidates('04a1b2c3')).toEqual([
      '0x' + Buffer.from('04A1B2C3').toString('hex').padEnd(64, '0'),
      '0x' + Buffer.from('04a1b2c3').toString('hex').padEnd(64, '0'),
      '0x04a1b2c3'.padEnd(66, '0'),
    ])
    expect(nfcIdCandidates('')).toEqual([])
  })

  it('shows the printed code when the on-chain value is padded text', () => {
    expect(readableNfcId('0x' + Buffer.from('04A1B2C3').toString('hex').padEnd(64, '0'))).toBe('04A1B2C3')
    expect(readableNfcId('0x' + 'ff'.repeat(32))).toBe('0x' + 'ff'.repeat(32))
    expect(readableNfcId('04A1B2C3')).toBe('04A1B2C3')
  })
})
