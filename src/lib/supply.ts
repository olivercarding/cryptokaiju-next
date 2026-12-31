// src/lib/supply.ts
// How the number of Kaiju is worded outside the live counters. The figure
// comes from the blockchain and is rounded down to the hundred, so that text
// saved an hour ago is still true and never disagrees with the live count on
// the home page.

/** 1670 -> 1600. Small or missing counts are returned as they are. */
export function roundedSupply(count: number | null | undefined): number | null {
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) return null
  const whole = Math.floor(count)
  return whole < 100 ? whole : Math.floor(whole / 100) * 100
}

const format = (value: number) => value.toLocaleString('en-US')

/** "more than 1,600", for use in a sentence. null when the count is unknown. */
export function supplyPhrase(count: number | null | undefined): string | null {
  const rounded = roundedSupply(count)
  if (rounded === null) return null
  return rounded < 100 ? format(rounded) : `more than ${format(rounded)}`
}

/** "1,600+", for a headline figure. null when the count is unknown. */
export function supplyBadge(count: number | null | undefined): string | null {
  const rounded = roundedSupply(count)
  if (rounded === null) return null
  return rounded < 100 ? format(rounded) : `${format(rounded)}+`
}
