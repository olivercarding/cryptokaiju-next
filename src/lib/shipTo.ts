// src/lib/shipTo.ts
// The destination a buyer picked before minting, kept in this browser so the
// shipping page starts with it and the shipping cost can be counted in one
// top-up. Only a country code from the shipping list is ever stored.

import { SHIPPING_COUNTRIES } from '@/lib/shipping'

export const SHIP_TO_KEY = 'kaiju:ship-to'

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

export const isShippingCountry = (code: unknown): code is string =>
  typeof code === 'string' && SHIPPING_COUNTRIES.some(country => country.code === code)

/** The saved destination, or null when none was chosen (or storage is unavailable). */
export function readShipTo(storage: Storage | null): string | null {
  if (!storage) return null
  try {
    const code = storage.getItem(SHIP_TO_KEY)
    return isShippingCountry(code) ? code : null
  } catch {
    return null
  }
}

/** Saves the destination; an empty or unknown code clears it. */
export function saveShipTo(storage: Storage | null, code: string | null): void {
  if (!storage) return
  try {
    // An empty value reads back as "none chosen".
    storage.setItem(SHIP_TO_KEY, isShippingCountry(code) ? code : '')
  } catch {
    // Storage is full or blocked: the choice simply is not remembered.
  }
}
