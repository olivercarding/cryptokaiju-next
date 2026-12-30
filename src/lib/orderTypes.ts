// src/lib/orderTypes.ts
// The one shape of a shipping order request, shared by the shipping page and
// the orders API.

export interface OrderNFT {
  nfcId: string
  name: string
  tokenUri: string
}

export interface OrderShippingInfo {
  firstName: string
  lastName: string
  email: string
  phone: string
  address1: string
  address2: string
  city: string
  state: string
  postalCode: string
  /** Country code from the shipping form, or OTHER. */
  country: string
  /** Country typed by the customer; required when `country` is OTHER. */
  countryName: string
  specialInstructions: string
}

/** Body of POST /api/orders. */
export interface OrderRequest {
  transactionHash: string
  walletAddress: string
  mintedNFTs: OrderNFT[]
  shippingInfo: OrderShippingInfo
}

/** Body of POST /api/orders/check. */
export interface OrderCheckRequest {
  nfcIds: string[]
}

export interface OrderCheckResponse {
  /** False when orders cannot be saved right now: do not take payment. */
  ready: boolean
  /** NFC IDs from the request that already have an order. */
  alreadyOrdered: string[]
}

export const EMPTY_SHIPPING_INFO: OrderShippingInfo = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  address1: '',
  address2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'US',
  countryName: '',
  specialInstructions: '',
}
