// src/lib/lookupCache.ts
// A small cache for Kaiju lookups, optionally kept in the browser's storage
// so a page reload does not fetch everything again. Values must be plain
// JSON (strings, numbers, arrays, objects): that is what comes back after a
// reload.

export interface CacheStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

interface Entry {
  data: unknown
  expires: number
}

export interface LookupCacheOptions {
  storage?: CacheStorage | null
  storageKey?: string
  maxEntries?: number
  /** How long to wait after a change before writing to storage, so a burst of changes is one write. */
  saveDelayMs?: number
  now?: () => number
  schedule?: (run: () => void, ms: number) => unknown
}

export class LookupCache {
  private readonly entries = new Map<string, Entry>()
  private readonly storage: CacheStorage | null
  private readonly storageKey: string
  private readonly maxEntries: number
  private readonly saveDelayMs: number
  private readonly now: () => number
  private readonly schedule: (run: () => void, ms: number) => unknown
  private savePending = false

  constructor(options: LookupCacheOptions = {}) {
    this.storage = options.storage ?? null
    this.storageKey = options.storageKey ?? 'kaiju_lookup_cache'
    this.maxEntries = options.maxEntries ?? 500
    this.saveDelayMs = options.saveDelayMs ?? 500
    this.now = options.now ?? Date.now
    this.schedule = options.schedule ?? ((run, ms) => setTimeout(run, ms))
    this.load()
  }

  get size(): number {
    return this.entries.size
  }

  get<T>(key: string): T | null {
    const entry = this.entries.get(key)
    if (!entry) return null
    if (entry.expires <= this.now()) {
      this.entries.delete(key)
      return null
    }
    // Most recently used goes last, so the oldest is evicted first.
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.data as T
  }

  set(key: string, data: unknown, ttlMs: number): void {
    this.entries.delete(key)
    while (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.entries.delete(oldest)
    }
    this.entries.set(key, { data, expires: this.now() + ttlMs })
    this.queueSave()
  }

  clear(): void {
    this.entries.clear()
    try {
      this.storage?.removeItem(this.storageKey)
    } catch {
      // Storage may be unavailable (private mode); the cache still works in memory.
    }
  }

  private queueSave(): void {
    if (!this.storage || this.savePending) return
    this.savePending = true
    this.schedule(() => {
      this.savePending = false
      this.save()
    }, this.saveDelayMs)
  }

  private save(): void {
    if (!this.storage) return
    const now = this.now()
    const live: Record<string, Entry> = {}
    for (const [key, entry] of this.entries) if (entry.expires > now) live[key] = entry
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(live))
    } catch {
      // Full or unavailable storage: keep going with the in-memory copy.
    }
  }

  private load(): void {
    if (!this.storage) return
    try {
      const stored = this.storage.getItem(this.storageKey)
      if (!stored) return
      const parsed: unknown = JSON.parse(stored)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
      const now = this.now()
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        const entry = value as Partial<Entry> | null
        if (entry && typeof entry === 'object' && typeof entry.expires === 'number' && entry.expires > now && 'data' in entry) {
          this.entries.set(key, { data: entry.data, expires: entry.expires })
        }
      }
    } catch {
      // Unreadable contents are ignored and overwritten on the next save.
    }
  }
}
