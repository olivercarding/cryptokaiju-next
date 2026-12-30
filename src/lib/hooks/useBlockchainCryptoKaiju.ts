// src/lib/hooks/useBlockchainCryptoKaiju.ts
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import BlockchainCryptoKaijuService, {
  type KaijuNFT,
  type OpenSeaAsset,
  type SearchResult,
} from '@/lib/services/BlockchainCryptoKaijuService'
import { CryptoKaijuError, ErrorFactory, ErrorHandler } from '@/lib/utils/errorHandling'
import { CancelledError, runWithRetry } from '@/lib/kaijuLookup'

/** One more attempt, two seconds later, when the chain could not be reached. */
const RETRY = { retries: 1, delayMs: 2000 }

/* ----------------------------------------------------------------------- */
/*  Search by token ID or NFC ID                                           */
/* ----------------------------------------------------------------------- */

export function useBlockchainKaijuSearch() {
  const [results, setResults] = useState<SearchResult[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<CryptoKaijuError | null>(null)
  const [query, setQuery] = useState('')

  // Only the latest search may change what is shown.
  const latest = useRef(0)
  useEffect(() => () => void (latest.current = -1), [])

  const search = useCallback(async (searchQuery: string) => {
    const trimmed = searchQuery.trim()
    if (latest.current < 0) return
    const run = ++latest.current

    setQuery(trimmed)
    if (!trimmed) {
      setResults([])
      setIsLoading(false)
      setError(ErrorFactory.validationError('query', searchQuery))
      return
    }

    setIsLoading(true)
    setError(null)
    try {
      const data = await BlockchainCryptoKaijuService.searchTokens(trimmed)
      if (latest.current !== run) return
      setResults(data)
    } catch (err) {
      if (latest.current !== run) return
      setError(ErrorHandler.normalize(err, { query: trimmed, action: 'search' }))
      setResults([])
    } finally {
      if (latest.current === run) setIsLoading(false)
    }
  }, [])

  const clear = useCallback(() => {
    if (latest.current >= 0) latest.current++
    setResults([])
    setError(null)
    setQuery('')
    setIsLoading(false)
  }, [])

  const retry = useCallback(() => {
    if (query) void search(query)
  }, [query, search])

  return {
    results,
    isLoading,
    error,
    query,
    hasQuery: query.length > 0,
    canRetry: error?.retryable || false,
    search,
    clear,
    retry,
  }
}

// Export alias for compatibility
export const useBlockchainNFTSearch = useBlockchainKaijuSearch

/* ----------------------------------------------------------------------- */
/*  One Kaiju by token ID                                                  */
/* ----------------------------------------------------------------------- */

interface KaijuState {
  kaiju: KaijuNFT | null
  openSeaData: OpenSeaAsset | null
  isLoading: boolean
  error: CryptoKaijuError | null
}

const EMPTY: KaijuState = { kaiju: null, openSeaData: null, isLoading: false, error: null }

export function useBlockchainKaiju(tokenId: string | null) {
  const [state, setState] = useState<KaijuState>(EMPTY)
  // Changing this number starts the load again (the "try again" button).
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!tokenId) {
      setState(EMPTY)
      return
    }

    // One chain of attempts per load. Leaving the page, or asking for another
    // token, cancels it, so nothing is left running in the background.
    let cancelled = false
    setState({ ...EMPTY, isLoading: true })

    runWithRetry(() => BlockchainCryptoKaijuService.getByTokenId(tokenId), {
      ...RETRY,
      shouldRetry: error => ErrorHandler.normalize(error).retryable,
      isCancelled: () => cancelled,
    }).then(
      result => {
        if (!cancelled) setState({ kaiju: result.nft, openSeaData: result.openSeaData, isLoading: false, error: null })
      },
      error => {
        if (cancelled || error instanceof CancelledError) return
        setState({ ...EMPTY, error: ErrorHandler.normalize(error, { tokenId, action: 'fetchKaiju' }) })
      }
    )

    return () => {
      cancelled = true
    }
  }, [tokenId, attempt])

  const retry = useCallback(() => setAttempt(count => count + 1), [])

  return {
    ...state,
    canRetry: state.error?.retryable || false,
    retry,
    refresh: retry,
  }
}
