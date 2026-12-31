// src/lib/checkout.ts
// What a wallet needs to hold to mint and pay for shipping, so a buyer who is
// short can add funds once for both. Pure arithmetic in wei: no network, no
// wallet. Amounts that could not be read stay null and are never guessed.

const WEI_PER_ETH = BigInt('1000000000000000000')
/** One millionth of an ETH: the step the shipping payment is rounded up to. */
const WEI_PER_MICRO_ETH = BigInt('1000000000000')
/** The step a top-up is rounded up to (0.0001 ETH). */
const WEI_PER_TOP_UP_STEP = BigInt('100000000000000')
const ZERO = BigInt(0)

/**
 * Gas allowed for minting one mystery box. Across every mint made through the
 * minting contract so far (237 transactions, blocks 14405146 to 21781794) the
 * most gas used for one box was 357,639; a mint of several boxes in one
 * transaction used less per box (as little as 288,774). This is that highest
 * figure, rounded up.
 */
export const MINT_GAS_PER_BOX = BigInt(360_000)

/** Gas for a plain ETH payment to an ordinary address, as the shipping payment is. Fixed by Ethereum. */
export const TRANSFER_GAS = BigInt(21_000)

/**
 * Network fees move between the moment they are read and the moment a
 * transaction is sent, so the allowance is one and a half times the fee at
 * the current gas price. An allowance, not a charge: what is not used stays
 * in the wallet.
 */
export const FEE_CUSHION_PERCENT = BigInt(150)

/** The fee allowance for `gas` units at the current gas price. */
export function feeAllowanceWei(gas: bigint, gasPriceWei: bigint): bigint {
  if (gas <= ZERO || gasPriceWei <= ZERO) return ZERO
  return (gas * gasPriceWei * FEE_CUSHION_PERCENT) / BigInt(100)
}

/**
 * A US dollar amount in wei at the given ETH price, rounded up to a millionth
 * of an ETH. This is the same rounding the shipping page uses for the amount
 * it asks for, so the two always agree. Null when the price is not known.
 */
export function usdToWei(usd: number, ethPriceUsd: number | null): bigint | null {
  if (ethPriceUsd === null || !Number.isFinite(ethPriceUsd) || !(ethPriceUsd > 0)) return null
  if (!Number.isFinite(usd) || !(usd >= 0)) return null
  const microEth = Math.ceil((usd / ethPriceUsd) * 1e6)
  if (!Number.isSafeInteger(microEth)) return null
  return BigInt(microEth) * WEI_PER_MICRO_ETH
}

export interface FundsNeededInput {
  /** Boxes to mint now. Zero when only shipping is being paid. */
  boxes: number
  /** Price of one box in wei, from the contract. Null while unknown. */
  mintPriceWei: bigint | null
  /** Shipping in US dollars for everything being sent, or null when no destination is chosen. */
  shippingUsd: number | null
  /** US dollars for one ETH. Null while unknown. */
  ethPriceUsd: number | null
  /** Current gas price in wei. Null while unknown. */
  gasPriceWei: bigint | null
}

export interface FundsNeeded {
  mintWei: bigint
  /** Null when no destination is chosen, or the ETH price is unknown. */
  shippingWei: bigint | null
  feeWei: bigint
  totalWei: bigint
  /** False when shipping was wanted but could not be priced, so the total leaves it out. */
  shippingPriced: boolean
}

/** Everything the wallet has to cover, or null when the mint price or network fee is unknown. */
export function fundsNeeded(input: FundsNeededInput): FundsNeeded | null {
  const boxes = Number.isInteger(input.boxes) && input.boxes > 0 ? input.boxes : 0
  if (input.gasPriceWei === null || input.gasPriceWei <= ZERO) return null
  if (boxes > 0 && (input.mintPriceWei === null || input.mintPriceWei <= ZERO)) return null

  const mintWei = boxes > 0 ? (input.mintPriceWei as bigint) * BigInt(boxes) : ZERO
  const wantsShipping = input.shippingUsd !== null && input.shippingUsd > 0
  const shippingWei = wantsShipping ? usdToWei(input.shippingUsd as number, input.ethPriceUsd) : null

  const gas = MINT_GAS_PER_BOX * BigInt(boxes) + (shippingWei !== null ? TRANSFER_GAS : ZERO)
  const feeWei = feeAllowanceWei(gas, input.gasPriceWei)

  return {
    mintWei,
    shippingWei,
    feeWei,
    totalWei: mintWei + (shippingWei ?? ZERO) + feeWei,
    shippingPriced: !wantsShipping || shippingWei !== null,
  }
}

/** How far a balance falls short of what is needed. Zero when it is enough. */
export function shortfallWei(neededWei: bigint, balanceWei: bigint): bigint {
  return neededWei > balanceWei ? neededWei - balanceWei : ZERO
}

/**
 * The amount to offer in the top-up window for a shortfall: ETH as a decimal
 * string, rounded up to 0.0001 so the purchase is never a sliver short.
 */
export function topUpAmountEth(shortWei: bigint): string {
  if (shortWei <= ZERO) return '0'
  const steps = (shortWei + WEI_PER_TOP_UP_STEP - BigInt(1)) / WEI_PER_TOP_UP_STEP
  return formatWei(steps * WEI_PER_TOP_UP_STEP, 4)
}

/** Wei as ETH with up to `digits` decimals, rounded up so a displayed amount is never less than the real one. */
export function formatWei(wei: bigint, digits = 4): string {
  if (wei <= ZERO) return '0'
  const unit = BigInt(10) ** BigInt(18 - digits)
  const rounded = (wei + unit - BigInt(1)) / unit
  const scale = BigInt(10) ** BigInt(digits)
  const whole = rounded / scale
  const fraction = (rounded % scale).toString().padStart(digits, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

/** Wei in US dollars at the given ETH price, or null when the price is unknown. */
export function weiToUsd(wei: bigint, ethPriceUsd: number | null): number | null {
  if (ethPriceUsd === null || !Number.isFinite(ethPriceUsd) || !(ethPriceUsd > 0)) return null
  // Micro-ETH keeps the number well inside what a double holds exactly.
  return (Number(wei / WEI_PER_MICRO_ETH) / 1e6) * ethPriceUsd
}

export { WEI_PER_ETH }
