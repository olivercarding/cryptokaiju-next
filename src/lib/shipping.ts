// src/lib/shipping.ts
// Shipping rates and the payment address, shared by the shipping page and the
// orders API so both sides calculate the same amount.

/** Wallet that receives shipping payments. Do not read this from configuration:
 *  a typo in an environment variable must not be able to redirect payments. */
export const SHIPPING_PAYMENT_ADDRESS = '0x7205a1b9c5cf6494ba2ceb5adcca831c05536912'

export interface ShippingRateUSD {
  country: string
  priceUSD: number
  estimatedDays: string
}

export const SHIPPING_RATES_USD: readonly ShippingRateUSD[] = [
  { country: 'US', priceUSD: 15.0, estimatedDays: '5-7 business days' },
  { country: 'CA', priceUSD: 18.0, estimatedDays: '7-10 business days' },
  { country: 'GB', priceUSD: 12.0, estimatedDays: '7-14 business days' },
  { country: 'DE', priceUSD: 14.0, estimatedDays: '7-14 business days' },
  { country: 'FR', priceUSD: 14.0, estimatedDays: '7-14 business days' },
  { country: 'AU', priceUSD: 22.0, estimatedDays: '10-14 business days' },
  { country: 'JP', priceUSD: 20.0, estimatedDays: '7-14 business days' },
  { country: 'OTHER', priceUSD: 25.0, estimatedDays: '14-21 business days' },
]

export const SHIPPING_COUNTRIES: readonly { code: string; name: string }[] = [
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'AU', name: 'Australia' },
  { code: 'JP', name: 'Japan' },
  { code: 'OTHER', name: 'Other Country' },
]

/** Rate for a country code; anything not listed is charged the OTHER rate. */
export function getShippingRateUSD(country: string): ShippingRateUSD {
  return (
    SHIPPING_RATES_USD.find(rate => rate.country === country) ??
    SHIPPING_RATES_USD.find(rate => rate.country === 'OTHER')!
  )
}

/** Total shipping in USD for a number of items going to one country. */
export function calculateShippingUSD(country: string, itemCount: number): number {
  if (!Number.isInteger(itemCount) || itemCount < 1) return 0
  return getShippingRateUSD(country).priceUSD * itemCount
}
