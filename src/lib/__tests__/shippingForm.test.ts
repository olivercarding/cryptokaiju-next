import { describe, expect, it } from 'vitest'
import { EMPTY_SHIPPING_INFO } from '@/lib/orderTypes'
import { firstInvalidField, shippingFormErrors } from '@/lib/shippingForm'

const complete = {
  ...EMPTY_SHIPPING_INFO,
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  address1: '1 Analytical Way',
  city: 'London',
  postalCode: 'N1 1AA',
  country: 'GB',
}

describe('shipping form checks', () => {
  it('accepts a complete form, with the optional fields left empty', () => {
    expect(shippingFormErrors(complete)).toEqual({})
    expect(firstInvalidField(shippingFormErrors(complete))).toBeNull()
  })

  it('reports every missing required field against that field', () => {
    const errors = shippingFormErrors({ ...EMPTY_SHIPPING_INFO, country: 'GB' })
    expect(Object.keys(errors).sort()).toEqual(['address1', 'city', 'email', 'firstName', 'lastName', 'postalCode'])
    for (const message of Object.values(errors)) expect(message).toMatch(/^Enter /)
  })

  it('does not ask for the optional fields', () => {
    const errors = shippingFormErrors({ ...EMPTY_SHIPPING_INFO, country: 'GB' })
    expect(errors.phone).toBeUndefined()
    expect(errors.address2).toBeUndefined()
    expect(errors.state).toBeUndefined()
    expect(errors.specialInstructions).toBeUndefined()
  })

  it('tells a missing email apart from a malformed one', () => {
    expect(shippingFormErrors({ ...complete, email: '  ' }).email).toBe('Enter your email address.')
    expect(shippingFormErrors({ ...complete, email: 'ada@example' }).email).toMatch(/valid email/)
    expect(shippingFormErrors({ ...complete, email: ' ada@example.com ' }).email).toBeUndefined()
  })

  it('treats spaces alone as empty', () => {
    expect(shippingFormErrors({ ...complete, city: '   ' }).city).toBe('Enter your city.')
  })

  it('asks for the country name only when "other" is chosen', () => {
    expect(shippingFormErrors({ ...complete, country: 'OTHER' }).countryName).toBe('Enter your country.')
    expect(shippingFormErrors({ ...complete, country: 'OTHER', countryName: 'Iceland' })).toEqual({})
    expect(shippingFormErrors({ ...complete, country: 'GB', countryName: '' }).countryName).toBeUndefined()
  })

  it('points at the first problem in the order the form is laid out', () => {
    expect(firstInvalidField(shippingFormErrors({ ...complete, postalCode: '', email: 'x' }))).toBe('email')
    expect(firstInvalidField(shippingFormErrors({ ...complete, lastName: '', firstName: '' }))).toBe('firstName')
  })
})
