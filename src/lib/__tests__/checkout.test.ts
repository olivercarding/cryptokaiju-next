// What a wallet has to hold to mint and pay for shipping, and how a shortfall
// is turned into a top-up amount.
import { describe, expect, it } from 'vitest'
import {
  FEE_CUSHION_PERCENT,
  MINT_GAS_PER_BOX,
  TRANSFER_GAS,
  feeAllowanceWei,
  formatWei,
  fundsNeeded,
  shortfallWei,
  topUpAmountEth,
  usdToWei,
  weiToUsd,
} from '@/lib/checkout'
import { parseEthPrice } from '@/lib/hooks/useEthPrice'
import { SHIP_TO_KEY, readShipTo, saveShipTo } from '@/lib/shipTo'
import { parseEther as toWei } from 'viem'

const GWEI = BigInt(1_000_000_000)
const ETH = BigInt('1000000000000000000')
const PRICE = BigInt('1000000000000000') // 0.001 ETH, the price on the contract today

describe('gas allowances', () => {
  it('allows more gas than any recent mint used', () => {
    // The most gas one box has used in each kind of mint on the minting
    // contract (single, several at once, and the allow-list forms of both).
    for (const used of [357_639, 353_581, 320_457, Math.ceil(3_758_601 / 11)]) {
      expect(MINT_GAS_PER_BOX).toBeGreaterThanOrEqual(BigInt(used))
    }
    expect(TRANSFER_GAS).toBe(BigInt(21_000))
  })

  it('is one and a half times the fee at the current gas price', () => {
    expect(FEE_CUSHION_PERCENT).toBe(BigInt(150))
    expect(feeAllowanceWei(BigInt(100_000), BigInt(10) * GWEI)).toBe(BigInt(1_500_000) * GWEI)
    expect(feeAllowanceWei(BigInt(0), GWEI)).toBe(BigInt(0))
    expect(feeAllowanceWei(BigInt(21_000), BigInt(0))).toBe(BigInt(0))
  })
})

describe('usdToWei', () => {
  it.each([
    [12, 2950.37],
    [15, 3000],
    [25, 1877.11],
    [66, 4123.9],
    [0.01, 3000],
  ])('asks for exactly what the shipping page sends: $%s at $%s', (usd, price) => {
    // The shipping page's own arithmetic for the amount it sends.
    const sent = toWei((Math.ceil((usd / price) * 1e6) / 1e6).toFixed(6))
    expect(usdToWei(usd, price)).toBe(sent)
  })

  it('never rounds down', () => {
    const wei = usdToWei(15, 2999.99)!
    expect(Number(wei) / 1e18).toBeGreaterThanOrEqual(15 / 2999.99)
  })

  it.each([null, 0, -1, NaN, Infinity])('has no answer for an ETH price of %s', price => {
    expect(usdToWei(15, price as number | null)).toBeNull()
  })
})

describe('fundsNeeded', () => {
  const base = { boxes: 2, mintPriceWei: PRICE, shippingUsd: 30, ethPriceUsd: 3000, gasPriceWei: BigInt(10) * GWEI }

  it('adds the mint, shipping and the fees for both transactions', () => {
    const needed = fundsNeeded(base)!
    expect(needed.mintWei).toBe(PRICE * BigInt(2))
    expect(needed.shippingWei).toBe(ETH / BigInt(100)) // $30 at $3,000
    expect(needed.feeWei).toBe(feeAllowanceWei(MINT_GAS_PER_BOX * BigInt(2) + TRANSFER_GAS, base.gasPriceWei))
    expect(needed.totalWei).toBe(needed.mintWei + needed.shippingWei! + needed.feeWei)
    expect(needed.shippingPriced).toBe(true)
  })

  it('leaves shipping out when no destination is chosen', () => {
    const needed = fundsNeeded({ ...base, shippingUsd: null })!
    expect(needed.shippingWei).toBeNull()
    expect(needed.feeWei).toBe(feeAllowanceWei(MINT_GAS_PER_BOX * BigInt(2), base.gasPriceWei))
    expect(needed.totalWei).toBe(needed.mintWei + needed.feeWei)
    expect(needed.shippingPriced).toBe(true)
  })

  it('says so when shipping was wanted but the ETH price is unknown, and does not guess it', () => {
    const needed = fundsNeeded({ ...base, ethPriceUsd: null })!
    expect(needed.shippingWei).toBeNull()
    expect(needed.shippingPriced).toBe(false)
    expect(needed.totalWei).toBe(needed.mintWei + needed.feeWei)
  })

  it('covers a shipping payment by itself', () => {
    const needed = fundsNeeded({ boxes: 0, mintPriceWei: null, shippingUsd: 15, ethPriceUsd: 3000, gasPriceWei: GWEI })!
    expect(needed.mintWei).toBe(BigInt(0))
    expect(needed.totalWei).toBe(usdToWei(15, 3000)! + feeAllowanceWei(TRANSFER_GAS, GWEI))
  })

  it.each([
    ['the gas price is unknown', { ...base, gasPriceWei: null }],
    ['the gas price is zero', { ...base, gasPriceWei: BigInt(0) }],
    ['the mint price is unknown', { ...base, mintPriceWei: null }],
    ['the mint price is zero', { ...base, mintPriceWei: BigInt(0) }],
  ])('gives no total when %s', (_name, input) => {
    expect(fundsNeeded(input)).toBeNull()
  })
})

describe('shortfall and top-up amount', () => {
  it('is zero when the wallet holds enough', () => {
    expect(shortfallWei(ETH, ETH)).toBe(BigInt(0))
    expect(shortfallWei(ETH, ETH * BigInt(2))).toBe(BigInt(0))
    expect(topUpAmountEth(BigInt(0))).toBe('0')
  })

  it('rounds the top-up up to 0.0001 ETH, so it always covers the shortfall', () => {
    expect(topUpAmountEth(BigInt(1))).toBe('0.0001')
    expect(topUpAmountEth(BigInt('100000000000000'))).toBe('0.0001')
    expect(topUpAmountEth(BigInt('100000000000001'))).toBe('0.0002')
    expect(topUpAmountEth(BigInt('12345678900000000'))).toBe('0.0124')
    expect(topUpAmountEth(ETH + BigInt(1))).toBe('1.0001')
    for (const short of [BigInt(1), BigInt('999999999999999'), BigInt('33300000000000000')]) {
      expect(toWei(topUpAmountEth(short))).toBeGreaterThanOrEqual(short)
    }
  })
})

describe('display', () => {
  it('shows ETH amounts rounded up, without trailing zeros', () => {
    expect(formatWei(BigInt(0))).toBe('0')
    expect(formatWei(PRICE)).toBe('0.001')
    expect(formatWei(ETH)).toBe('1')
    expect(formatWei(BigInt('1234567890000000'))).toBe('0.0013')
    expect(formatWei(BigInt('1234567890000000'), 6)).toBe('0.001235')
  })

  it('gives a dollar figure only when the ETH price is known', () => {
    expect(weiToUsd(ETH / BigInt(100), 3000)).toBeCloseTo(30, 6)
    expect(weiToUsd(ETH, null)).toBeNull()
    expect(weiToUsd(ETH, 0)).toBeNull()
  })
})

describe('parseEthPrice', () => {
  it('reads the price', () => expect(parseEthPrice({ ethereum: { usd: 3012.55 } })).toBe(3012.55))
  it.each([null, {}, { ethereum: {} }, { ethereum: { usd: '3000' } }, { ethereum: { usd: 0 } }, { ethereum: { usd: -5 } }, { ethereum: { usd: NaN } }])(
    'has no price for %j',
    body => expect(parseEthPrice(body)).toBeNull(),
  )
})

describe('the saved destination', () => {
  const storage = () => {
    const data = new Map<string, string>()
    return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) }
  }

  it('remembers a country from the shipping list', () => {
    const s = storage()
    saveShipTo(s, 'JP')
    expect(s.data.get(SHIP_TO_KEY)).toBe('JP')
    expect(readShipTo(s)).toBe('JP')
  })

  it('forgets it when "Decide later" is chosen', () => {
    const s = storage()
    saveShipTo(s, 'GB')
    saveShipTo(s, null)
    expect(readShipTo(s)).toBeNull()
  })

  it('stores and returns nothing that is not on the list', () => {
    const s = storage()
    saveShipTo(s, '<script>')
    expect(readShipTo(s)).toBeNull()
    s.data.set(SHIP_TO_KEY, 'XX')
    expect(readShipTo(s)).toBeNull()
  })

  it('copes with storage that is missing or blocked', () => {
    expect(readShipTo(null)).toBeNull()
    expect(() => saveShipTo(null, 'US')).not.toThrow()
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(readShipTo(blocked)).toBeNull()
    expect(() => saveShipTo(blocked, 'US')).not.toThrow()
  })
})
