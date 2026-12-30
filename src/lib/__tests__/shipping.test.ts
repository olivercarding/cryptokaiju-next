import { describe, expect, it } from 'vitest'
import { calculateShippingUSD, getShippingRateUSD, SHIPPING_COUNTRIES, SHIPPING_PAYMENT_ADDRESS, SHIPPING_RATES_USD } from '@/lib/shipping'

describe('shipping rates', () => {
  it('has a rate for every country offered in the form', () => {
    for (const country of SHIPPING_COUNTRIES) {
      expect(SHIPPING_RATES_USD.some(rate => rate.country === country.code)).toBe(true)
    }
  })

  it('charges the listed rate per item', () => {
    expect(calculateShippingUSD('US', 1)).toBe(15)
    expect(calculateShippingUSD('GB', 3)).toBe(36)
  })

  it('charges the OTHER rate for a country that is not listed', () => {
    expect(getShippingRateUSD('BR').country).toBe('OTHER')
    expect(calculateShippingUSD('BR', 2)).toBe(50)
  })

  it('returns 0 for a count that is not a positive whole number', () => {
    expect(calculateShippingUSD('US', 0)).toBe(0)
    expect(calculateShippingUSD('US', -1)).toBe(0)
    expect(calculateShippingUSD('US', 1.5)).toBe(0)
  })

  it('keeps the payment address a well-formed, fixed address', () => {
    expect(SHIPPING_PAYMENT_ADDRESS).toMatch(/^0x[0-9a-f]{40}$/)
  })
})
