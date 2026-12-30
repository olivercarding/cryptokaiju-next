// src/lib/server/paymentVerification.ts
// Checks a shipping payment on-chain before an order is accepted.

import { SHIPPING_PAYMENT_ADDRESS } from '@/lib/shipping'
import { ethCall, getTransaction, getTransactionReceipt, RpcUnavailableError, type RpcFetch } from './ethRpc'

const KAIJU_NFT_ADDRESS = '0x102c527714ab7e652630cac7a30abb482b041fd0'
const SELECTOR_NFC_DETAILS = '0x5cacd319' // nfcDetails(bytes32)
const SELECTOR_OWNER_OF = '0x6352211e' // ownerOf(uint256)

// BigInt() calls rather than literals: the project's compile target predates them.
const ZERO = BigInt(0)
const WEI_PER_ETH = BigInt('1000000000000000000')
const WEI_PER_MICRO_ETH = BigInt('1000000000000')

/** A payment below this share of the expected amount is flagged for review. */
const MIN_PAID_RATIO = 0.9

export type PaymentRejection =
  | 'not_found' // not visible yet, or never existed
  | 'pending' // broadcast but not mined
  | 'failed' // mined and reverted
  | 'wrong_recipient'
  | 'wrong_sender'

export type PaymentCheck =
  | { outcome: 'rejected'; code: PaymentRejection }
  | {
      outcome: 'accepted'
      valueWei: bigint
      paidEth: string
      ethPriceUSD: number | null
      /** Reasons a person should look at this order before fulfilling it. */
      reviewReasons: string[]
    }

export function weiToEthString(wei: bigint, decimals = 6): string {
  const base = WEI_PER_ETH
  const whole = wei / base
  const fraction = (wei % base).toString().padStart(18, '0').slice(0, decimals)
  return `${whole}.${fraction}`
}

/** Expected payment in wei for a USD amount at a given ETH price. */
export function usdToWei(usd: number, ethPriceUSD: number): bigint {
  if (!(ethPriceUSD > 0) || !(usd >= 0)) return ZERO
  // Work in micro-ETH to stay inside safe integer range.
  const microEth = Math.round((usd / ethPriceUSD) * 1e6)
  return BigInt(microEth) * WEI_PER_MICRO_ETH
}

export async function fetchEthPriceUSD(fetchImpl: RpcFetch = fetch): Promise<number | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetchImpl(
      'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd',
      { signal: controller.signal, cache: 'no-store' }
    )
    if (!response.ok) return null
    const data = (await response.json()) as { ethereum?: { usd?: number } }
    const price = data.ethereum?.usd
    return typeof price === 'number' && price > 0 ? price : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export interface VerifyPaymentInput {
  transactionHash: string
  walletAddress: string
  expectedUSD: number
}

/**
 * Verifies that `transactionHash` is a confirmed ETH transfer from
 * `walletAddress` to the shipping wallet. Throws RpcUnavailableError when the
 * chain cannot be read, so the caller can ask the client to retry.
 */
export async function verifyShippingPayment(
  input: VerifyPaymentInput,
  deps: { fetchImpl?: RpcFetch; ethPriceUSD?: number | null } = {}
): Promise<PaymentCheck> {
  const tx = await getTransaction(input.transactionHash, deps.fetchImpl)
  if (!tx) return { outcome: 'rejected', code: 'not_found' }

  if (!tx.to || tx.to.toLowerCase() !== SHIPPING_PAYMENT_ADDRESS.toLowerCase()) {
    return { outcome: 'rejected', code: 'wrong_recipient' }
  }
  if (tx.from.toLowerCase() !== input.walletAddress.toLowerCase()) {
    return { outcome: 'rejected', code: 'wrong_sender' }
  }

  const receipt = await getTransactionReceipt(input.transactionHash, deps.fetchImpl)
  if (!receipt) return { outcome: 'rejected', code: 'pending' }
  if (receipt.status !== '0x1') return { outcome: 'rejected', code: 'failed' }

  const valueWei = BigInt(tx.value)
  const reviewReasons: string[] = []

  const ethPriceUSD =
    deps.ethPriceUSD !== undefined ? deps.ethPriceUSD : await fetchEthPriceUSD(deps.fetchImpl)

  if (ethPriceUSD === null) {
    reviewReasons.push('ETH price unavailable at verification; amount not checked')
  } else {
    const expectedWei = usdToWei(input.expectedUSD, ethPriceUSD)
    const minimumWei = (expectedWei * BigInt(Math.round(MIN_PAID_RATIO * 100))) / BigInt(100)
    if (valueWei < minimumWei) {
      reviewReasons.push(
        `Paid ${weiToEthString(valueWei)} ETH, expected about ${weiToEthString(expectedWei)} ETH ($${input.expectedUSD.toFixed(2)})`
      )
    }
  }

  return { outcome: 'accepted', valueWei, paidEth: weiToEthString(valueWei), ethPriceUSD, reviewReasons }
}

const BYTES32 = /^0x[0-9a-fA-F]{64}$/

/**
 * On-chain (bytes32) forms an NFC ID may take. The mint flow sends bytes32
 * hex; older data uses the short code printed on the tag, which is stored
 * on-chain as ASCII padded with zeros.
 */
export function nfcIdCandidates(nfcId: string): string[] {
  const raw = nfcId.trim()
  if (BYTES32.test(raw)) return [raw.toLowerCase()]
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return [`0x${raw.toLowerCase()}`]

  const clean = raw.replace(/^0x/, '')
  if (!clean || clean.length > 32 || !/^[\x20-\x7e]+$/.test(clean)) return []
  const ascii = (value: string) => '0x' + Buffer.from(value, 'ascii').toString('hex').padEnd(64, '0')
  const candidates = [ascii(clean.toUpperCase()), ascii(clean)]
  if (/^[0-9a-fA-F]+$/.test(clean) && clean.length % 2 === 0) {
    candidates.push('0x' + clean.toLowerCase().padEnd(64, '0'))
  }
  return [...new Set(candidates)]
}

/** The code printed on the tag, when the on-chain value is padded ASCII. */
export function readableNfcId(nfcId: string): string {
  if (!BYTES32.test(nfcId)) return nfcId
  const bytes = Buffer.from(nfcId.slice(2), 'hex')
  let end = bytes.length
  while (end > 0 && bytes[end - 1] === 0) end--
  const text = bytes.subarray(0, end).toString('ascii')
  return end > 0 && /^[\x21-\x7e]+$/.test(text) ? text : nfcId
}

export interface OwnershipCheck {
  /** Reasons a person should review the order. Empty when everything checks out. */
  reasons: string[]
  /** Token ID for each NFC ID that was found on-chain. */
  tokenIds: Record<string, string>
}

/**
 * Checks that each NFC ID belongs to a token the wallet owns. Never throws:
 * anything that cannot be confirmed comes back as a review reason, so a paid
 * order is still recorded and a person decides.
 */
export async function checkTokenOwnership(
  nfcIds: string[],
  walletAddress: string,
  fetchImpl?: RpcFetch
): Promise<OwnershipCheck> {
  const reasons: string[] = []
  const tokenIds: Record<string, string> = {}
  const wallet = walletAddress.toLowerCase()

  for (const nfcId of nfcIds) {
    const label = readableNfcId(nfcId)
    const candidates = nfcIdCandidates(nfcId)
    if (candidates.length === 0) {
      reasons.push(`NFC ID ${label} is not in a recognised format; ownership not checked`)
      continue
    }
    try {
      let tokenIdHex: string | null = null
      for (const candidate of candidates) {
        const details = await ethCall(KAIJU_NFT_ADDRESS, SELECTOR_NFC_DETAILS + candidate.slice(2), fetchImpl)
        // Returns (uint256 tokenId, bytes32 nfcId, string tokenUri, uint256 dob).
        if (!details || details.length < 2 + 64 * 2) continue
        const returnedNfc = '0x' + details.slice(66, 130)
        if (returnedNfc.toLowerCase() !== candidate) continue
        tokenIdHex = details.slice(2, 66)
        break
      }
      if (!tokenIdHex) {
        reasons.push(`NFC ID ${label} was not found on-chain`)
        continue
      }
      tokenIds[nfcId] = BigInt('0x' + tokenIdHex).toString()

      const owner = await ethCall(KAIJU_NFT_ADDRESS, SELECTOR_OWNER_OF + tokenIdHex, fetchImpl)
      if (!owner || owner.length < 66) {
        reasons.push(`Owner of token #${tokenIds[nfcId]} could not be read`)
        continue
      }
      const ownerAddress = '0x' + owner.slice(-40).toLowerCase()
      if (ownerAddress !== wallet) {
        reasons.push(`Paying wallet does not own token #${tokenIds[nfcId]} (NFC ID ${label})`)
      }
    } catch (error) {
      if (error instanceof RpcUnavailableError) {
        reasons.push(`Ownership of NFC ID ${label} could not be checked (chain unavailable)`)
      } else {
        reasons.push(`Ownership of NFC ID ${label} could not be checked`)
      }
    }
  }

  return { reasons, tokenIds }
}
