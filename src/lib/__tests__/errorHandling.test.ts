import { describe, expect, it } from 'vitest'
import { CryptoKaijuError, ErrorFactory, ErrorHandler, ErrorType } from '@/lib/utils/errorHandling'
import { ChainUnavailableError, InvalidLookupError } from '@/lib/kaijuLookup'

describe('classifying errors', () => {
  it('goes by the kind of error', () => {
    expect(ErrorHandler.normalize(new ChainUnavailableError())).toMatchObject({ type: ErrorType.NETWORK, retryable: true })
    expect(ErrorHandler.normalize(new InvalidLookupError('tokenId', '1.5'))).toMatchObject({ type: ErrorType.VALIDATION, retryable: false })
    expect(ErrorHandler.normalize(new DOMException('The operation timed out', 'TimeoutError'))).toMatchObject({ type: ErrorType.NETWORK, retryable: true })
    expect(ErrorHandler.normalize(new DOMException('Aborted', 'AbortError'))).toMatchObject({ type: ErrorType.NETWORK, retryable: true })
  })

  it('does not go by words that happen to be in the message', () => {
    for (const message of ['Cannot read properties of undefined (reading "fetch")', 'Token 404 is special', 'limit of 429 reached', 'network of friends', 'timeout is not defined', 'not found in translation']) {
      expect(ErrorHandler.normalize(new Error(message)), message).toMatchObject({ type: ErrorType.UNKNOWN, retryable: false })
    }
    expect(ErrorHandler.normalize('plain text')).toMatchObject({ type: ErrorType.UNKNOWN, retryable: false, message: 'plain text' })
    expect(ErrorHandler.normalize(undefined)).toMatchObject({ type: ErrorType.UNKNOWN, retryable: false })
  })

  it('leaves an error that is already classified alone', () => {
    const notFound = ErrorFactory.nftNotFound('12')
    expect(ErrorHandler.normalize(notFound)).toBe(notFound)
    expect(notFound).toBeInstanceOf(CryptoKaijuError)
    expect(notFound).toMatchObject({ type: ErrorType.NOT_FOUND, retryable: false })
    expect(ErrorFactory.nfcNotFound('04AA')).toMatchObject({ type: ErrorType.NOT_FOUND, retryable: false })
  })
})
