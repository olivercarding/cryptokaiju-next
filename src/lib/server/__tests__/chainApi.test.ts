// What the browser may ask the site to read from Ethereum, and the answers.
import { describe, expect, it } from 'vitest'
import { MAX_CALLS, parseChainReadRequest, readChainStats, runChainRead } from '@/lib/server/chainApi'
import { RpcUnavailableError } from '@/lib/server/ethRpc'
import {
  KAIJU_NFT_ADDRESS,
  MERKLE_MINTER_ADDRESS,
  MULTICALL3_ADDRESS,
  SELECTOR_MINT_PRICE,
  SELECTOR_TOTAL_SUPPLY,
  tokenDetailsCall,
} from '@/lib/kaijuAbi'
import { encodeAggregate3Answer, uint } from '@/lib/__tests__/multicallAnswer'

const HASH = '0x' + 'ab'.repeat(32)
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'

interface RpcRequest {
  method: string
  params: any[]
}

/** A JSON-RPC node that answers with `answer(request)`; records what it was asked. */
function node(answer: (request: RpcRequest) => unknown) {
  const requests: RpcRequest[] = []
  const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body)) as RpcRequest
    requests.push(request)
    return Response.json({ jsonrpc: '2.0', id: 1, result: answer(request) })
  }) as typeof fetch
  return { fetchImpl, requests }
}

const down = (async () => new Response('down', { status: 503 })) as typeof fetch

describe('parseChainReadRequest', () => {
  it('accepts read calls to the two contracts and a receipt lookup', () => {
    expect(parseChainReadRequest({ type: 'calls', target: 'kaiju', calls: [tokenDetailsCall('1600')] })).toEqual({
      type: 'calls',
      target: 'kaiju',
      calls: [tokenDetailsCall('1600')],
    })
    expect(parseChainReadRequest({ type: 'calls', target: 'minter', calls: [SELECTOR_MINT_PRICE] })).toMatchObject({ target: 'minter' })
    expect(parseChainReadRequest({ type: 'receipt', hash: HASH.toUpperCase().replace('0X', '0x') })).toEqual({ type: 'receipt', hash: HASH })
  })

  it.each([
    ['nothing', null],
    ['a raw JSON-RPC request', { jsonrpc: '2.0', method: 'eth_sendRawTransaction', params: ['0x00'] }],
    ['another contract', { type: 'calls', target: '0x' + '11'.repeat(20), calls: [SELECTOR_TOTAL_SUPPLY] }],
    ['an inherited name as the contract', { type: 'calls', target: 'constructor', calls: [SELECTOR_TOTAL_SUPPLY] }],
    ['no calls', { type: 'calls', target: 'kaiju', calls: [] }],
    ['too many calls', { type: 'calls', target: 'kaiju', calls: Array(MAX_CALLS + 1).fill(SELECTOR_TOTAL_SUPPLY) }],
    ['a call that is not hex', { type: 'calls', target: 'kaiju', calls: ['totalSupply()'] }],
    ['a call with a partial argument', { type: 'calls', target: 'kaiju', calls: [SELECTOR_TOTAL_SUPPLY + 'ff'] }],
    ['a call far longer than any the site makes', { type: 'calls', target: 'kaiju', calls: [SELECTOR_TOTAL_SUPPLY + '0'.repeat(64 * 5)] }],
    ['a call that is not text', { type: 'calls', target: 'kaiju', calls: [42] }],
    ['a short hash', { type: 'receipt', hash: '0x1234' }],
    ['an unknown kind of request', { type: 'balance', address: '0x' + '11'.repeat(20) }],
  ])('refuses %s', (_name, body) => {
    expect(parseChainReadRequest(body)).toBeNull()
  })
})

describe('runChainRead', () => {
  it('runs the calls through Multicall3 against the named contract only', async () => {
    const { fetchImpl, requests } = node(() => encodeAggregate3Answer([uint(5), null]))
    const answer = await runChainRead({ type: 'calls', target: 'minter', calls: [SELECTOR_MINT_PRICE, '0xdeadbeef'] }, fetchImpl)

    expect(answer).toEqual({ results: [uint(5), null] })
    expect(requests).toHaveLength(1)
    expect(requests[0].method).toBe('eth_call')
    expect(requests[0].params[0].to).toBe(MULTICALL3_ADDRESS)
    // The inner calls go to the minter and nowhere else.
    const data: string = requests[0].params[0].data
    expect(data).toContain(MERKLE_MINTER_ADDRESS.slice(2).toLowerCase())
    expect(data).not.toContain(KAIJU_NFT_ADDRESS.slice(2))
  })

  it('reports an unreachable chain as unavailable, never as an answer', async () => {
    await expect(runChainRead({ type: 'calls', target: 'kaiju', calls: [SELECTOR_TOTAL_SUPPLY] }, down)).rejects.toBeInstanceOf(RpcUnavailableError)
    await expect(runChainRead({ type: 'receipt', hash: HASH }, down)).rejects.toBeInstanceOf(RpcUnavailableError)
  })

  it('answers null for a transaction no node has seen mined', async () => {
    const { fetchImpl } = node(() => null)
    expect(await runChainRead({ type: 'receipt', hash: HASH }, fetchImpl)).toEqual({ receipt: null })
  })

  it('returns the outcome and only the Kaiju contract events of a receipt', async () => {
    const kaijuLog = { address: KAIJU_NFT_ADDRESS.toUpperCase().replace('0X', '0x'), topics: [TRANSFER, uint(0), uint(1), uint(1713)], data: '0x' }
    const otherLog = { address: '0x' + '22'.repeat(20), topics: [TRANSFER], data: '0x' }
    const { fetchImpl } = node(() => ({ status: '0x1', from: '0x' + '33'.repeat(20), logs: [otherLog, kaijuLog] }))

    expect(await runChainRead({ type: 'receipt', hash: HASH }, fetchImpl)).toEqual({
      receipt: { status: 'success', logs: [{ address: kaijuLog.address, topics: kaijuLog.topics }] },
    })
  })

  it('reports a failed transaction as reverted', async () => {
    const { fetchImpl } = node(() => ({ status: '0x0', logs: [] }))
    expect(await runChainRead({ type: 'receipt', hash: HASH }, fetchImpl)).toEqual({ receipt: { status: 'reverted', logs: [] } })
  })

  it.each([
    ['no status', { logs: [] }],
    ['an unknown status', { status: '0x2', logs: [] }],
    ['no events list', { status: '0x1' }],
    ['a malformed event', { status: '0x1', logs: [{ address: 5, topics: [] }] }],
  ])('does not guess the outcome of a receipt with %s', async (_name, receipt) => {
    const { fetchImpl } = node(() => receipt)
    await expect(runChainRead({ type: 'receipt', hash: HASH }, fetchImpl)).rejects.toBeInstanceOf(RpcUnavailableError)
  })
})

describe('readChainStats', () => {
  const answering = (supply: string | null, price: string | null) =>
    node(request => encodeAggregate3Answer([String(request.params[0].data).includes(KAIJU_NFT_ADDRESS.slice(2)) ? supply : price]))

  it('reads the minted count and the price', async () => {
    const { fetchImpl, requests } = answering(uint(1713), uint(BigInt('60000000000000000')))
    expect(await readChainStats(fetchImpl)).toEqual({ mintPriceWei: '60000000000000000', totalSupply: 1713 })
    expect(requests).toHaveLength(2)
  })

  it('gives null, not zero, for a number the contract did not answer', async () => {
    expect(await readChainStats(answering(null, uint(7)).fetchImpl)).toEqual({ mintPriceWei: '7', totalSupply: null })
    expect(await readChainStats(answering(uint(3), null).fetchImpl)).toEqual({ mintPriceWei: null, totalSupply: 3 })
    // A price of zero is never offered.
    expect(await readChainStats(answering(uint(3), uint(0)).fetchImpl)).toEqual({ mintPriceWei: null, totalSupply: 3 })
  })

  it('fails when the chain cannot be read', async () => {
    await expect(readChainStats(down)).rejects.toBeInstanceOf(RpcUnavailableError)
  })
})

describe('wallet funds', () => {
  const ADDRESS = '0x' + 'Ab'.repeat(20)

  it('accepts an address and nothing else', () => {
    expect(parseChainReadRequest({ type: 'funds', address: ADDRESS })).toEqual({ type: 'funds', address: ADDRESS.toLowerCase() })
    for (const address of [undefined, '', '0x1234', 'vitalik.eth', ADDRESS + '00', 42, [ADDRESS]]) {
      expect(parseChainReadRequest({ type: 'funds', address })).toBeNull()
    }
  })

  it('reads the balance and the gas price, and nothing else', async () => {
    const { fetchImpl, requests } = node(request => (request.method === 'eth_getBalance' ? '0x2386f26fc10000' : '0x3b9aca00'))
    expect(await runChainRead({ type: 'funds', address: ADDRESS.toLowerCase() }, fetchImpl)).toEqual({
      balanceWei: '10000000000000000',
      gasPriceWei: '1000000000',
    })
    expect(requests.map(request => request.method).sort()).toEqual(['eth_gasPrice', 'eth_getBalance'])
    expect(requests.find(request => request.method === 'eth_getBalance')!.params).toEqual([ADDRESS.toLowerCase(), 'latest'])
  })

  it('reports an empty wallet as zero, not as unknown', async () => {
    const { fetchImpl } = node(request => (request.method === 'eth_getBalance' ? '0x0' : '0x1'))
    expect(await runChainRead({ type: 'funds', address: ADDRESS.toLowerCase() }, fetchImpl)).toEqual({ balanceWei: '0', gasPriceWei: '1' })
  })

  it.each([
    ['a balance that is not a number', (r: RpcRequest) => (r.method === 'eth_getBalance' ? 'lots' : '0x1')],
    ['a gas price of zero', (r: RpcRequest) => (r.method === 'eth_getBalance' ? '0x5' : '0x0')],
    ['a missing gas price', (r: RpcRequest) => (r.method === 'eth_getBalance' ? '0x5' : null)],
  ])('gives no answer for %s', async (_name, answer) => {
    await expect(runChainRead({ type: 'funds', address: ADDRESS.toLowerCase() }, node(answer).fetchImpl)).rejects.toBeInstanceOf(RpcUnavailableError)
  })

  it('gives no answer when the chain cannot be reached', async () => {
    await expect(runChainRead({ type: 'funds', address: ADDRESS.toLowerCase() }, down)).rejects.toBeInstanceOf(RpcUnavailableError)
  })
})
