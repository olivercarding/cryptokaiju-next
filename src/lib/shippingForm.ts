// src/lib/shippingForm.ts
// What is wrong with a shipping form, field by field, so each problem can be
// shown next to the field it belongs to and read out with it.
import type { OrderShippingInfo } from '@/lib/orderTypes'

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export type ShippingField = keyof OrderShippingInfo
export type ShippingFormErrors = Partial<Record<ShippingField, string>>

/** The fields in the order they appear on the form. */
export const SHIPPING_FIELD_ORDER: ShippingField[] = [
  'firstName', 'lastName', 'email', 'phone', 'address1', 'address2',
  'city', 'state', 'postalCode', 'country', 'countryName', 'specialInstructions',
]

export function shippingFormErrors(form: OrderShippingInfo): ShippingFormErrors {
  const errors: ShippingFormErrors = {}
  if (!form.firstName.trim()) errors.firstName = 'Enter your first name.'
  if (!form.lastName.trim()) errors.lastName = 'Enter your last name.'
  if (!form.email.trim()) errors.email = 'Enter your email address.'
  else if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = 'Enter a valid email address, like name@example.com.'
  if (!form.address1.trim()) errors.address1 = 'Enter your street address.'
  if (!form.city.trim()) errors.city = 'Enter your city.'
  if (!form.postalCode.trim()) errors.postalCode = 'Enter your postal code.'
  if (!form.country.trim()) errors.country = 'Choose your country.'
  if (form.country === 'OTHER' && !form.countryName.trim()) errors.countryName = 'Enter your country.'
  return errors
}

/** The first field with a problem, in form order, or null when there is none. */
export function firstInvalidField(errors: ShippingFormErrors): ShippingField | null {
  return SHIPPING_FIELD_ORDER.find(field => errors[field]) ?? null
}
