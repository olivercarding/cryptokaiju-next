// src/lib/utils/errorHandling.ts
import { ChainUnavailableError, InvalidLookupError } from '@/lib/kaijuLookup'

export enum ErrorType {
    NETWORK = 'NETWORK',
    CONTRACT = 'CONTRACT', 
    IPFS = 'IPFS',
    OPENSEA = 'OPENSEA',
    VALIDATION = 'VALIDATION',
    SECURITY = 'SECURITY',
    NOT_FOUND = 'NOT_FOUND',
    RATE_LIMIT = 'RATE_LIMIT',
    UNKNOWN = 'UNKNOWN'
  }
  
  export enum ErrorSeverity {
    LOW = 'LOW',       // Info/warning, doesn't block functionality
    MEDIUM = 'MEDIUM', // Partial functionality affected
    HIGH = 'HIGH',     // Core functionality blocked
    CRITICAL = 'CRITICAL' // App-breaking error
  }
  
  export interface EnhancedError {
    type: ErrorType
    severity: ErrorSeverity
    message: string
    userMessage: string
    technicalDetails?: string
    suggestions?: string[]
    retryable: boolean
    timestamp: Date
    context?: Record<string, any>
  }
  
  export class CryptoKaijuError extends Error {
    public readonly type: ErrorType
    public readonly severity: ErrorSeverity
    public readonly userMessage: string
    public readonly technicalDetails?: string
    public readonly suggestions: string[]
    public readonly retryable: boolean
    public readonly timestamp: Date
    public readonly context?: Record<string, any>
  
    constructor(config: {
      type: ErrorType
      severity: ErrorSeverity
      message: string
      userMessage: string
      technicalDetails?: string
      suggestions?: string[]
      retryable?: boolean
      context?: Record<string, any>
    }) {
      super(config.message)
      this.name = 'CryptoKaijuError'
      this.type = config.type
      this.severity = config.severity
      this.userMessage = config.userMessage
      this.technicalDetails = config.technicalDetails
      this.suggestions = config.suggestions || []
      this.retryable = config.retryable ?? false
      this.timestamp = new Date()
      this.context = config.context
    }
  
    toEnhancedError(): EnhancedError {
      return {
        type: this.type,
        severity: this.severity,
        message: this.message,
        userMessage: this.userMessage,
        technicalDetails: this.technicalDetails,
        suggestions: this.suggestions,
        retryable: this.retryable,
        timestamp: this.timestamp,
        context: this.context
      }
    }
  }
  
  /**
   * Error factory for common CryptoKaiju errors
   */
  export class ErrorFactory {
    static nftNotFound(identifier: string): CryptoKaijuError {
      return new CryptoKaijuError({
        type: ErrorType.NOT_FOUND,
        severity: ErrorSeverity.MEDIUM,
        message: `NFT not found: ${identifier}`,
        userMessage: `Could not find the requested CryptoKaiju.`,
        technicalDetails: `No NFT found with identifier: ${identifier}`,
        suggestions: [
          'Double-check the Token ID or NFC ID',
          'Make sure you\'re scanning the NFC chip correctly',
          'Try searching in the Kaijudex instead'
        ],
        retryable: false,
        context: { identifier, searchType: /^\d+$/.test(identifier) ? 'tokenId' : 'nfcId' }
      })
    }
  
    static nfcNotFound(nfcId: string): CryptoKaijuError {
      return new CryptoKaijuError({
        type: ErrorType.NOT_FOUND,
        severity: ErrorSeverity.MEDIUM,
        message: `No token has NFC ID: ${nfcId}`,
        userMessage: `No Kaiju has this NFC ID.`,
        technicalDetails: `The contract has no token for NFC ID: ${nfcId}`,
        suggestions: [
          'Check the ID for typos',
          'Scan the chip again, holding your phone close to the Kaiju\'s foot',
          'Contact support if this Kaiju should exist'
        ],
        retryable: false,
        context: { nfcId, searchType: 'nfcId' }
      })
    }
  
    static networkError(details?: string): CryptoKaijuError {
      return new CryptoKaijuError({
        type: ErrorType.NETWORK,
        severity: ErrorSeverity.HIGH,
        message: details || 'The blockchain could not be read',
        userMessage: `The blockchain could not be reached just now. Please try again in a moment.`,
        technicalDetails: details,
        suggestions: [
          'Check your internet connection',
          'Wait a moment and try again'
        ],
        retryable: true,
        context: { network: 'ethereum' }
      })
    }
  
    static validationError(field: string, value: any): CryptoKaijuError {
      return new CryptoKaijuError({
        type: ErrorType.VALIDATION,
        severity: ErrorSeverity.MEDIUM,
        message: `Validation failed for ${field}: ${value}`,
        userMessage: `Please check your input and try again.`,
        technicalDetails: `Invalid value for field ${field}: ${value}`,
        suggestions: [
          'Double-check the format of your input',
          'Make sure all required fields are filled',
          'Contact support if you believe this is correct'
        ],
        retryable: false,
        context: { field, value, validationType: 'input' }
      })
    }
  
    static securityError(details: string): CryptoKaijuError {
      return new CryptoKaijuError({
        type: ErrorType.SECURITY,
        severity: ErrorSeverity.CRITICAL,
        message: `Security validation failed: ${details}`,
        userMessage: `Security check failed. Please refresh and try again.`,
        technicalDetails: details,
        suggestions: [
          'Refresh the page completely',
          'Clear your browser cache',
          'Make sure you\'re on the official CryptoKaiju website',
          'Contact support if the issue persists'
        ],
        retryable: false,
        context: { security: true, critical: true }
      })
    }
  }
  
  /**
   * Error handler utility for consistent error processing
   */
  export class ErrorHandler {
    /**
     * Convert any error to a CryptoKaijuError.
     *
     * The kind of error decides what it becomes, never words that happen to
     * be in its message. Anything unrecognised is reported as unexpected and
     * is not retried automatically.
     */
    static normalize(error: unknown, context?: Record<string, any>): CryptoKaijuError {
      if (error instanceof CryptoKaijuError) {
        return error
      }

      if (error instanceof ChainUnavailableError) {
        return ErrorFactory.networkError(error.message)
      }

      if (error instanceof InvalidLookupError) {
        return ErrorFactory.validationError(error.field, error.value)
      }

      // fetch() gives up with one of these when a request is cut off or times out.
      const name = error instanceof Error ? error.name : ''
      if (name === 'AbortError' || name === 'TimeoutError') {
        return ErrorFactory.networkError('The request timed out')
      }

      const errorMessage = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Unknown error'
      return new CryptoKaijuError({
        type: ErrorType.UNKNOWN,
        severity: ErrorSeverity.MEDIUM,
        message: errorMessage,
        userMessage: 'Something went wrong. Please try again.',
        technicalDetails: errorMessage,
        suggestions: [
          'Try refreshing the page',
          'Contact support if the issue persists'
        ],
        retryable: false,
        context: { ...context, originalError: error }
      })
    }
  
    /**
     * Log error with appropriate level
     */
    static log(error: CryptoKaijuError): void {
      const logData = {
        type: error.type,
        severity: error.severity,
        message: error.message,
        userMessage: error.userMessage,
        retryable: error.retryable,
        timestamp: error.timestamp,
        context: error.context
      }
  
      switch (error.severity) {
        case ErrorSeverity.CRITICAL:
          console.error('🚨 CRITICAL ERROR:', logData)
          break
        case ErrorSeverity.HIGH:
          console.error('❌ HIGH SEVERITY ERROR:', logData)
          break
        case ErrorSeverity.MEDIUM:
          console.warn('⚠️ MEDIUM SEVERITY ERROR:', logData)
          break
        case ErrorSeverity.LOW:
          console.log('ℹ️ LOW SEVERITY ERROR:', logData)
          break
      }
    }
  
    /**
     * Get user-friendly error message
     */
    static getUserMessage(error: any): string {
      const normalized = ErrorHandler.normalize(error)
      return normalized.userMessage
    }
  
    /**
     * Check if error is retryable
     */
    static isRetryable(error: any): boolean {
      const normalized = ErrorHandler.normalize(error)
      return normalized.retryable
    }
  
    /**
     * Get suggestions for fixing error
     */
    static getSuggestions(error: any): string[] {
      const normalized = ErrorHandler.normalize(error)
      return normalized.suggestions
    }
  }
